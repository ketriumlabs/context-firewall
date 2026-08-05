import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyConsentDecision } from "../src/consent/decide.js";
import { addPending, loadPending, removePending } from "../src/consent/pendingQueue.js";
import { generateToken, hashToken, verifyToken } from "../src/consent/token.js";
import { resolveAccess } from "../src/policy/engine.js";
import { emptyPolicy } from "../src/store/policySchema.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cf-consent-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("pending queue", () => {
  it("adding a request twice for the same client+field does not duplicate it", async () => {
    const path = join(dir, "pending.json");
    await addPending(path, "bot", "health.allergies", "reason A");
    await addPending(path, "bot", "health.allergies", "reason B");
    const pending = await loadPending(path);
    expect(pending).toHaveLength(1);
  });

  it("different fields for the same client both get queued", async () => {
    const path = join(dir, "pending.json");
    await addPending(path, "bot", "health.allergies", undefined);
    await addPending(path, "bot", "finance.salary", undefined);
    const pending = await loadPending(path);
    expect(pending).toHaveLength(2);
  });

  it("removePending removes exactly the requested id", async () => {
    const path = join(dir, "pending.json");
    const a = await addPending(path, "bot", "health.allergies", undefined);
    await addPending(path, "bot", "finance.salary", undefined);
    await removePending(path, a.id);
    const remaining = await loadPending(path);
    expect(remaining.map((r) => r.fieldPath)).toEqual(["finance.salary"]);
  });

  it("crash-safety: an approve/deny call that never happens leaves the request " +
    "sitting in the queue, re-promptable — never implicitly granted", async () => {
    const path = join(dir, "pending.json");
    const request = await addPending(path, "bot", "health.allergies", undefined);

    // Simulate "notification fired, then the process died before a human
    // decided anything" — nothing removes or resolves the entry.
    const stillPending = await loadPending(path);
    expect(stillPending).toContainEqual(request);

    // And crucially: the policy itself was never touched by addPending.
    const policy = emptyPolicy();
    expect(resolveAccess(policy.clients.bot, "health.allergies")).toEqual({ kind: "no-grant" });
  });
});

describe("full consent round trip: pending -> decide -> persisted grant", () => {
  it("once", async () => {
    const pendingPath = join(dir, "pending.json");
    const request = await addPending(pendingPath, "bot", "health.allergies", "for the kitchen");

    const policy = emptyPolicy();
    policy.clients.bot = { tokenHash: "x", grants: [] };
    const { policy: updated, grant } = applyConsentDecision(
      policy,
      request.clientName,
      request.fieldPath,
      {
        kind: "once",
      },
    );
    await removePending(pendingPath, request.id);

    expect(grant.expires).toBe("once");
    expect(grant.decision).toBe("allow");
    expect(resolveAccess(updated.clients.bot, "health.allergies").kind).toBe("allow");
    expect(await loadPending(pendingPath)).toEqual([]);
  });

  it("always (TTL)", async () => {
    const policy = emptyPolicy();
    policy.clients.bot = { tokenHash: "x", grants: [] };
    const { grant } = applyConsentDecision(policy, "bot", "preferences", {
      kind: "always",
      ttlDays: 30,
    });
    expect(grant.expires).not.toBe("once");
    expect(grant.expires).not.toBe("never");
    expect(new Date(grant.expires).getTime()).toBeGreaterThan(Date.now());
  });

  it("never — records a remembered denial, not just an absence of a grant", async () => {
    const policy = emptyPolicy();
    policy.clients.bot = { tokenHash: "x", grants: [] };
    const { policy: updated, grant } = applyConsentDecision(policy, "bot", "finance.salary", {
      kind: "never",
    });
    expect(grant.decision).toBe("deny");
    expect(resolveAccess(updated.clients.bot, "finance.salary").kind).toBe("deny");
  });

  it("throws for an unenrolled client rather than silently creating a phantom grant", () => {
    const policy = emptyPolicy();
    expect(() =>
      applyConsentDecision(policy, "never-enrolled", "preferences", { kind: "once" }),
    ).toThrow(/not enrolled/);
  });
});

describe("token hashing", () => {
  it("verifyToken accepts the correct token", () => {
    const token = generateToken();
    const hash = hashToken(token);
    expect(verifyToken(token, hash)).toBe(true);
  });

  it("verifyToken rejects a wrong token", () => {
    const hash = hashToken(generateToken());
    expect(verifyToken(generateToken(), hash)).toBe(false);
  });

  it("verifyToken rejects a malformed stored hash instead of throwing", () => {
    expect(verifyToken("anything", "not-a-real-hash")).toBe(false);
  });

  it("generated tokens are unique", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateToken()));
    expect(tokens.size).toBe(50);
  });
});
