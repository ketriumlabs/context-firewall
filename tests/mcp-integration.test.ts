import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyConsentDecision } from "../src/consent/decide.js";
import { generateToken, hashToken } from "../src/consent/token.js";
import { resolvePaths } from "../src/paths.js";
import { createServer } from "../src/server/server.js";
import { emptyPolicy } from "../src/store/policySchema.js";
import { loadPolicy, saveContext, savePolicy } from "../src/store/yaml.js";

let dir: string;
let paths: ReturnType<typeof resolvePaths>;
let token: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cf-mcp-"));
  paths = resolvePaths(dir);
  token = generateToken();

  await saveContext(paths.contextPath, {
    version: 1,
    identity: { name: "Jane Testperson" },
    preferences: { diet: "vegetarian" },
    health: { allergies: ["peanuts"] },
    finance: { salary: 999999 },
  });

  const policy = emptyPolicy();
  policy.discoverable = ["identity", "preferences"];
  policy.clients["test-agent"] = { tokenHash: hashToken(token), grants: [] };
  await savePolicy(paths.policyPath, policy);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function connectedClient() {
  const server = await createServer({ ...paths, token });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return { client, server };
}

describe("MCP server integration (real SDK client, in-process)", () => {
  it("lists the three tools", async () => {
    const { client } = await connectedClient();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_context",
      "list_available",
      "request_access",
    ]);
  });

  it("list_available returns only discoverable namespaces", async () => {
    const { client } = await connectedClient();
    const result = await client.callTool({ name: "list_available", arguments: {} });
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(text).toContain("identity");
    expect(text).toContain("preferences");
    expect(text).not.toContain("health");
    expect(text).not.toContain("finance");
  });

  it("get_context on an ungranted field returns a no-grant message, not the data", async () => {
    const { client } = await connectedClient();
    const result = await client.callTool({
      name: "get_context",
      arguments: { field: "health.allergies" },
    });
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(text).not.toContain("peanuts");
    expect(text.toLowerCase()).toContain("no grant");
  });

  it("get_context on a granted field returns the real value", async () => {
    const policy = await loadPolicy(paths.policyPath);
    const { policy: updated } = applyConsentDecision(policy, "test-agent", "health.allergies", {
      kind: "once",
    });
    await savePolicy(paths.policyPath, updated);

    const { client } = await connectedClient();
    const result = await client.callTool({
      name: "get_context",
      arguments: { field: "health.allergies" },
    });
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(text).toContain("peanuts");
  });

  it("full round trip: request_access -> pending -> approve -> get_context succeeds", async () => {
    const { client } = await connectedClient();

    const requestResult = await client.callTool({
      name: "request_access",
      arguments: { field: "preferences.diet", reason: "personalizing a recommendation" },
    });
    const requestText = (requestResult.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(requestText.toLowerCase()).toContain("waiting");

    // A human approves out-of-band (this is what `context-firewall approve` does).
    const policy = await loadPolicy(paths.policyPath);
    const { policy: updated } = applyConsentDecision(policy, "test-agent", "preferences.diet", {
      kind: "always",
      ttlDays: 30,
    });
    await savePolicy(paths.policyPath, updated);

    const readResult = await client.callTool({
      name: "get_context",
      arguments: { field: "preferences.diet" },
    });
    const readText = (readResult.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(readText).toContain("vegetarian");
  });

  it("never touches finance.salary throughout an unrelated session — the restaurant-agent demo's core claim", async () => {
    const { client } = await connectedClient();
    await client.callTool({ name: "request_access", arguments: { field: "health.allergies" } });

    const policy = await loadPolicy(paths.policyPath);
    const { policy: updated } = applyConsentDecision(policy, "test-agent", "health.allergies", {
      kind: "once",
    });
    await savePolicy(paths.policyPath, updated);

    await client.callTool({ name: "get_context", arguments: { field: "health.allergies" } });

    const salaryResult = await client.callTool({
      name: "get_context",
      arguments: { field: "finance.salary" },
    });
    const salaryText = (salaryResult.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(salaryText).not.toContain("999999");
  });
});

describe("createServer — auth", () => {
  it("rejects a token that matches no enrolled client", async () => {
    await expect(createServer({ ...paths, token: "wrong-token" })).rejects.toThrow(
      /No enrolled client/,
    );
  });
});
