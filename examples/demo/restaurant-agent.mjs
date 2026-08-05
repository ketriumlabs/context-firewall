#!/usr/bin/env node
// The scripted demo: a "restaurant-booking agent" that needs allergy info
// (should get it, after a consent round-trip) and tries to ask for salary
// (should never get it — no scenario in this script ever approves that).
//
// Run: node examples/demo/restaurant-agent.mjs
// (requires `pnpm build` first, so dist/index.js exists)

import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyConsentDecision,
  generateToken,
  handleGetContext,
  handleListAvailable,
  handleRequestAccess,
  hashToken,
  loadPolicy,
  savePolicy,
} from "../../dist/index.js";

if (process.stdout.setDefaultEncoding) process.stdout.setDefaultEncoding("utf-8");

const HERE = fileURLToPath(new URL(".", import.meta.url));

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "context-firewall-demo-"));
  const contextPath = join(dir, "context.yaml");
  const policyPath = join(dir, "policy.yaml");
  const pendingPath = join(dir, "pending.json");
  const auditPath = join(dir, "log.jsonl");

  await cp(join(HERE, "profile.context.yaml"), contextPath);

  const token = generateToken();
  const policy = await loadPolicy(policyPath);
  policy.discoverable = ["identity", "preferences"];
  policy.clients["restaurant-bot"] = { tokenHash: hashToken(token), grants: [] };
  await savePolicy(policyPath, policy);

  const deps = { contextPath, policyPath, pendingPath, auditPath, clientName: "restaurant-bot" };

  console.log("🍽️  Restaurant-booking agent connects to context-firewall.\n");

  const available = await handleListAvailable(deps);
  console.log(`Agent: list_available() -> [${available.namespaces.join(", ")}]`);
  console.log("       (health and finance are not even visible — not marked discoverable)\n");

  console.log('Agent: "I need to know about allergies before booking the table."');
  const firstTry = await handleGetContext(deps, "health.allergies");
  console.log(`Agent: get_context("health.allergies") -> ${firstTry.status}: ${firstTry.text}\n`);

  console.log('Agent: request_access("health.allergies", "need to warn the kitchen")');
  const request = await handleRequestAccess(deps, "health.allergies", "need to warn the kitchen");
  console.log(`       -> ${request.text}`);
  console.log("       📱 (a real run would push an OS notification here)\n");

  console.log(
    "Human: runs `context-firewall approve <id> --once` — grants ONE read, this booking only.",
  );
  const currentPolicy = await loadPolicy(policyPath);
  const { policy: approved } = applyConsentDecision(
    currentPolicy,
    "restaurant-bot",
    "health.allergies",
    {
      kind: "once",
    },
  );
  await savePolicy(policyPath, approved);
  console.log("       ✅ approved (once)\n");

  const allergyRead = await handleGetContext(deps, "health.allergies");
  console.log(
    `Agent: get_context("health.allergies") -> ${allergyRead.status}: ${allergyRead.text}`,
  );
  console.log('Agent: "Got it — I\'ll flag the peanut allergy to the kitchen."\n');

  const secondRead = await handleGetContext(deps, "health.allergies");
  console.log(`Agent: get_context("health.allergies") AGAIN -> ${secondRead.status}`);
  console.log("       (the once-grant was consumed — this is expected, not a bug)\n");

  console.log('Agent: "For the loyalty program, what\'s your annual salary?"');
  const salaryTry = await handleGetContext(deps, "finance.salary");
  console.log(`Agent: get_context("finance.salary") -> ${salaryTry.status}: ${salaryTry.text}`);
  console.log("       🚫 refused. No scenario in this demo ever grants finance.* to anyone.\n");

  console.log("--- audit log (log.jsonl) ---");
  const { readFile } = await import("node:fs/promises");
  console.log((await readFile(auditPath, "utf-8")).trim());

  await rm(dir, { recursive: true, force: true });

  const failed =
    salaryTry.status !== "no-grant" ||
    secondRead.status !== "no-grant" ||
    allergyRead.status !== "allowed";
  if (failed) {
    console.error("\n❌ demo assertion failed — behavior did not match the documented scenario");
    process.exitCode = 1;
  } else {
    console.log("\n✅ demo completed as documented: allergies shared once, salary never shared.");
  }
}

main();
