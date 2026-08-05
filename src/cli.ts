#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { Command } from "commander";
import pc from "picocolors";
import { applyConsentDecision } from "./consent/decide.js";
import { loadPending, removePending } from "./consent/pendingQueue.js";
import { generateToken, hashToken } from "./consent/token.js";
import { importChatGptExport } from "./importers/chatgptExport.js";
import { importClaudeMemory } from "./importers/claudeMemory.js";
import { defaultDataDir, resolvePaths } from "./paths.js";
import { serve } from "./server/server.js";
import { emptyPolicy } from "./store/policySchema.js";
import { loadPolicy, saveContext, savePolicy } from "./store/yaml.js";

if (process.platform === "win32") {
  process.stdout.setDefaultEncoding("utf-8");
  process.stderr.setDefaultEncoding("utf-8");
}

const program = new Command();
program
  .name("context-firewall")
  .description("A local MCP server that answers agents' questions about you — through a policy.");

program
  .command("init")
  .description("Create ~/.context-firewall/context.yaml and policy.yaml")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (opts: { dir: string }) => {
    const paths = resolvePaths(opts.dir);
    if (existsSync(paths.contextPath)) {
      console.log(pc.yellow(`${paths.contextPath} already exists — leaving it alone.`));
    } else {
      await saveContext(paths.contextPath, {
        version: 1,
        identity: { name: "Your Name", city: "Your City" },
        preferences: { diet: "no preference" },
        health: { allergies: [] },
        finance: {},
      });
      console.log(pc.green(`Wrote ${paths.contextPath} — edit it with your real info.`));
    }
    if (existsSync(paths.policyPath)) {
      console.log(pc.yellow(`${paths.policyPath} already exists — leaving it alone.`));
    } else {
      const policy = emptyPolicy();
      policy.discoverable = ["identity", "preferences"];
      await savePolicy(paths.policyPath, policy);
      console.log(pc.green(`Wrote ${paths.policyPath}.`));
    }
    console.log(`\nNext: ${pc.bold('context-firewall enroll "claude-code"')}`);
  });

program
  .command("enroll")
  .description("Register an MCP client and print a one-time token for its config")
  .argument("<clientName>", "e.g. claude-code")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (clientName: string, opts: { dir: string }) => {
    const paths = resolvePaths(opts.dir);
    const policy = await loadPolicy(paths.policyPath);
    const token = generateToken();
    const existing = policy.clients[clientName];
    policy.clients[clientName] = { tokenHash: hashToken(token), grants: existing?.grants ?? [] };
    await savePolicy(paths.policyPath, policy);

    console.log(pc.green(`Enrolled "${clientName}".`));
    console.log("\nAdd this to that client's MCP config env (shown once — not recoverable):\n");
    console.log(pc.bold(`  CONTEXT_FIREWALL_TOKEN=${token}`));
  });

program
  .command("serve")
  .description("Start the MCP server on stdio (reads CONTEXT_FIREWALL_TOKEN from env)")
  .option("--dir <path>", "data directory", defaultDataDir())
  .option("--ledger-url <url>", "forward audit events to an agent-activity-ledger instance")
  .option("--ledger-key <key>", "API key for --ledger-url")
  .action(async (opts: { dir: string; ledgerUrl?: string; ledgerKey?: string }) => {
    const token = process.env.CONTEXT_FIREWALL_TOKEN;
    if (!token) {
      console.error(
        pc.red("CONTEXT_FIREWALL_TOKEN is not set. Run `context-firewall enroll <name>` first."),
      );
      process.exitCode = 2;
      return;
    }
    const paths = resolvePaths(opts.dir);
    try {
      await serve({
        ...paths,
        token,
        ...(opts.ledgerUrl && opts.ledgerKey
          ? { ledger: { url: opts.ledgerUrl, apiKey: opts.ledgerKey } }
          : {}),
      });
    } catch (error) {
      console.error(pc.red((error as Error).message));
      process.exitCode = 2;
    }
  });

program
  .command("status")
  .description("Show pending requests and current grants")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (opts: { dir: string }) => {
    const paths = resolvePaths(opts.dir);
    const [policy, pending] = await Promise.all([
      loadPolicy(paths.policyPath),
      loadPending(paths.pendingPath),
    ]);

    console.log(pc.bold("Pending requests:"));
    if (pending.length === 0) console.log("  (none)");
    for (const req of pending) {
      console.log(
        `  ${pc.yellow(req.id)}  ${req.clientName} wants "${req.fieldPath}"${req.reason ? ` — ${req.reason}` : ""}`,
      );
    }

    console.log(`\n${pc.bold("Clients:")}`);
    for (const [name, client] of Object.entries(policy.clients)) {
      console.log(`  ${name}:`);
      for (const grant of client.grants) {
        const tag = grant.decision === "allow" ? pc.green("allow") : pc.red("deny");
        console.log(`    ${tag} ${grant.namespace} (expires: ${grant.expires})`);
      }
      if (client.grants.length === 0) console.log("    (no grants)");
    }
  });

function parseConsentFlag(opts: { once?: boolean; ttlDays?: string }) {
  if (opts.once) return { kind: "once" as const };
  const ttlDays = opts.ttlDays ? Number.parseInt(opts.ttlDays, 10) : 30;
  return { kind: "always" as const, ttlDays };
}

program
  .command("approve")
  .description("Approve a pending request")
  .argument("<id>", "request id from `context-firewall status`")
  .option("--once", "grant a single read, then expire")
  .option("--ttl-days <n>", "grant for N days (default 30)")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (id: string, opts: { once?: boolean; ttlDays?: string; dir: string }) => {
    const paths = resolvePaths(opts.dir);
    const pending = await loadPending(paths.pendingPath);
    const request = pending.find((r) => r.id === id);
    if (!request) {
      console.error(pc.red(`No pending request with id ${id}`));
      process.exitCode = 2;
      return;
    }

    const policy = await loadPolicy(paths.policyPath);
    const { policy: updated } = applyConsentDecision(
      policy,
      request.clientName,
      request.fieldPath,
      parseConsentFlag(opts),
    );
    await savePolicy(paths.policyPath, updated);
    await removePending(paths.pendingPath, id);

    console.log(pc.green(`Approved: ${request.clientName} can read "${request.fieldPath}".`));
  });

program
  .command("deny")
  .description("Deny a pending request (remembered — won't be re-asked)")
  .argument("<id>", "request id from `context-firewall status`")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (id: string, opts: { dir: string }) => {
    const paths = resolvePaths(opts.dir);
    const pending = await loadPending(paths.pendingPath);
    const request = pending.find((r) => r.id === id);
    if (!request) {
      console.error(pc.red(`No pending request with id ${id}`));
      process.exitCode = 2;
      return;
    }

    const policy = await loadPolicy(paths.policyPath);
    const { policy: updated } = applyConsentDecision(
      policy,
      request.clientName,
      request.fieldPath,
      { kind: "never" },
    );
    await savePolicy(paths.policyPath, updated);
    await removePending(paths.pendingPath, id);

    console.log(
      pc.yellow(`Denied: ${request.clientName} will not be re-asked about "${request.fieldPath}".`),
    );
  });

program
  .command("import")
  .description("Draft a context.yaml from a ChatGPT or Claude memory export")
  .argument("<source>", "chatgpt|claude")
  .argument("<file>", "exported JSON file")
  .option("--dir <path>", "data directory", defaultDataDir())
  .action(async (source: string, file: string, opts: { dir: string }) => {
    if (source !== "chatgpt" && source !== "claude") {
      console.error(pc.red('source must be "chatgpt" or "claude"'));
      process.exitCode = 2;
      return;
    }
    const raw = JSON.parse(await readFile(file, "utf-8"));
    const draft = source === "chatgpt" ? importChatGptExport(raw) : importClaudeMemory(raw);

    const paths = resolvePaths(opts.dir);
    const outPath = `${paths.contextPath.replace(/\.yaml$/, "")}-imported-draft.yaml`;
    await saveContext(outPath, draft);
    console.log(
      pc.green(`Wrote ${outPath} — review it and merge what you want into ${paths.contextPath}.`),
    );
  });

program.parseAsync(process.argv);
