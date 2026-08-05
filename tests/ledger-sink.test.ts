import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import addFormats from "ajv-formats";
import Ajv2020 from "ajv/dist/2020.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forwardToLedger } from "../src/audit/ledgerSink.js";
import { makeAuditEntry } from "../src/audit/log.js";

const SCHEMA_PATH = fileURLToPath(new URL("./fixtures/agent-event.v0.json", import.meta.url));

async function loadValidator() {
  const schema = JSON.parse(await readFile(SCHEMA_PATH, "utf-8"));
  const ajv = new Ajv2020({ strict: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

describe("forwardToLedger — contract test against pinned agent-event.v0.json", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let capturedBody: unknown;

  beforeEach(() => {
    capturedBody = undefined;
    fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      capturedBody = JSON.parse((init as RequestInit).body as string);
      return new Response(null, { status: 201 });
    });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("emits a payload that validates against agent-event.v0.json for every outcome", async () => {
    const validate = await loadValidator();
    const outcomes = ["allowed", "denied", "no-grant", "consent-decided"] as const;

    for (const outcome of outcomes) {
      const entry = makeAuditEntry("restaurant-bot", "health.allergies", outcome, "test detail");
      await forwardToLedger({ url: "http://127.0.0.1:8420", apiKey: "lgr_test" }, entry);

      const valid = validate(capturedBody);
      expect(valid, JSON.stringify(validate.errors)).toBe(true);
    }
  });

  it("sends the correct Authorization header and URL", async () => {
    const entry = makeAuditEntry("bot", "preferences", "allowed");
    await forwardToLedger({ url: "http://127.0.0.1:8420/", apiKey: "lgr_secret" }, entry);

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:8420/v1/events");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer lgr_secret");
  });

  it("never throws when the ledger is unreachable", async () => {
    fetchSpy.mockRestore();
    fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));

    const entry = makeAuditEntry("bot", "preferences", "allowed");
    await expect(
      forwardToLedger({ url: "http://127.0.0.1:9999", apiKey: "x" }, entry),
    ).resolves.toBeUndefined();
  });
});
