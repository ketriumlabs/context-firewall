import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  consumeOnceGrant,
  covers,
  discoverableNamespaces,
  isExpired,
  resolveAccess,
} from "../src/policy/engine.js";
import type { ClientPolicy, Grant, PolicyFile } from "../src/store/policySchema.js";

function grant(overrides: Partial<Grant> = {}): Grant {
  return {
    namespace: "preferences",
    access: "read",
    decision: "allow",
    expires: "never",
    grantedAt: new Date("2026-01-01T00:00:00Z").toISOString(),
    ...overrides,
  };
}

describe("covers", () => {
  it("a namespace-level grant covers its sub-fields", () => {
    expect(covers("health", "health.allergies")).toBe(true);
  });
  it("an exact match covers itself", () => {
    expect(covers("health.allergies", "health.allergies")).toBe(true);
  });
  it("a field-level grant does not cover its parent namespace", () => {
    expect(covers("health.allergies", "health")).toBe(false);
  });
  it("a field-level grant does not cover a sibling field", () => {
    expect(covers("health.allergies", "health.conditions")).toBe(false);
  });
  it("unrelated namespaces never match", () => {
    expect(covers("preferences", "health.allergies")).toBe(false);
  });
});

describe("resolveAccess — deny-by-default", () => {
  it("returns no-grant for an unenrolled client", () => {
    expect(resolveAccess(undefined, "preferences")).toEqual({ kind: "no-grant" });
  });

  it("returns no-grant when the client has no matching grant", () => {
    const client: ClientPolicy = { tokenHash: "x", grants: [grant({ namespace: "preferences" })] };
    expect(resolveAccess(client, "finance.salary")).toEqual({ kind: "no-grant" });
  });

  it("returns no-grant for a client with zero grants at all", () => {
    const client: ClientPolicy = { tokenHash: "x", grants: [] };
    expect(resolveAccess(client, "anything")).toEqual({ kind: "no-grant" });
  });

  it("an allow grant resolves to allow", () => {
    const client: ClientPolicy = { tokenHash: "x", grants: [grant({ decision: "allow" })] };
    const result = resolveAccess(client, "preferences");
    expect(result.kind).toBe("allow");
  });

  it("a deny grant resolves to deny, not no-grant (remembered refusal)", () => {
    const client: ClientPolicy = { tokenHash: "x", grants: [grant({ decision: "deny" })] };
    const result = resolveAccess(client, "preferences");
    expect(result.kind).toBe("deny");
  });
});

describe("resolveAccess — TTL expiry", () => {
  it("an expired grant is treated as no-grant, not allow", () => {
    const client: ClientPolicy = {
      tokenHash: "x",
      grants: [grant({ expires: "2026-01-01T00:00:00Z" })],
    };
    const result = resolveAccess(client, "preferences", new Date("2026-06-01T00:00:00Z"));
    expect(result.kind).toBe("no-grant");
  });

  it("a not-yet-expired grant still resolves to allow", () => {
    const client: ClientPolicy = {
      tokenHash: "x",
      grants: [grant({ expires: "2026-12-31T00:00:00Z" })],
    };
    const result = resolveAccess(client, "preferences", new Date("2026-06-01T00:00:00Z"));
    expect(result.kind).toBe("allow");
  });

  it('"never" never expires', () => {
    expect(isExpired(grant({ expires: "never" }), new Date("2099-01-01"))).toBe(false);
  });

  it('"once" is never reported as expired by isExpired (consumption is separate)', () => {
    expect(isExpired(grant({ expires: "once" }), new Date("2099-01-01"))).toBe(false);
  });
});

describe("resolveAccess — specificity", () => {
  it("a field-level grant wins over a namespace-level grant for that field", () => {
    const client: ClientPolicy = {
      tokenHash: "x",
      grants: [
        grant({ namespace: "health", decision: "allow", grantedAt: "2026-01-01T00:00:00Z" }),
        grant({
          namespace: "health.allergies",
          decision: "deny",
          grantedAt: "2026-01-02T00:00:00Z",
        }),
      ],
    };
    const result = resolveAccess(client, "health.allergies");
    expect(result.kind).toBe("deny");
  });

  it("ties broken by most recently granted", () => {
    const client: ClientPolicy = {
      tokenHash: "x",
      grants: [
        grant({ namespace: "preferences", decision: "deny", grantedAt: "2026-01-01T00:00:00Z" }),
        grant({ namespace: "preferences", decision: "allow", grantedAt: "2026-01-02T00:00:00Z" }),
      ],
    };
    const result = resolveAccess(client, "preferences");
    expect(result.kind).toBe("allow");
  });
});

describe("discoverableNamespaces — the hard-to-get-right one", () => {
  const policy: PolicyFile = {
    version: 1,
    defaults: "deny",
    discoverable: ["identity", "preferences"],
    clients: {},
  };

  it("only returns namespaces explicitly listed as discoverable", () => {
    expect(
      discoverableNamespaces(policy, ["identity", "preferences", "health", "finance"]),
    ).toEqual(["identity", "preferences"]);
  });

  it("never returns a namespace absent from the actual context file, even if listed as discoverable", () => {
    // discoverable lists "identity" and "preferences", but only "identity" actually exists
    expect(discoverableNamespaces(policy, ["identity"])).toEqual(["identity"]);
  });

  it("returns nothing when nothing overlaps", () => {
    expect(discoverableNamespaces(policy, ["health", "finance"])).toEqual([]);
  });

  it("does not leak a namespace via partial/prefix matching", () => {
    const namespacesInContext = ["health-public"]; // superficially similar to "health", not in discoverable list
    expect(discoverableNamespaces(policy, namespacesInContext)).toEqual([]);
  });

  it("property: every returned name is always a subset of both the discoverable list and the available list", () => {
    fc.assert(
      fc.property(fc.array(fc.string()), fc.array(fc.string()), (discoverable, available) => {
        const testPolicy: PolicyFile = { version: 1, defaults: "deny", discoverable, clients: {} };
        const result = discoverableNamespaces(testPolicy, available);
        for (const name of result) {
          expect(discoverable).toContain(name);
          expect(available).toContain(name);
        }
      }),
    );
  });
});

describe("consumeOnceGrant", () => {
  it("removes the exact once-grant that was used", () => {
    const usedGrant = grant({
      namespace: "health.allergies",
      expires: "once",
      grantedAt: "2026-01-01T00:00:00Z",
    });
    const policy: PolicyFile = {
      version: 1,
      defaults: "deny",
      discoverable: [],
      clients: { bot: { tokenHash: "x", grants: [usedGrant] } },
    };
    const updated = consumeOnceGrant(policy, "bot", usedGrant);
    expect(updated.clients.bot?.grants).toEqual([]);
  });

  it("does not remove a different grant with the same namespace but different grantedAt", () => {
    const used = grant({
      namespace: "health.allergies",
      expires: "once",
      grantedAt: "2026-01-01T00:00:00Z",
    });
    const other = grant({
      namespace: "health.allergies",
      expires: "once",
      grantedAt: "2026-02-01T00:00:00Z",
    });
    const policy: PolicyFile = {
      version: 1,
      defaults: "deny",
      discoverable: [],
      clients: { bot: { tokenHash: "x", grants: [used, other] } },
    };
    const updated = consumeOnceGrant(policy, "bot", used);
    expect(updated.clients.bot?.grants).toEqual([other]);
  });

  it("does nothing for a non-once grant", () => {
    const permanentGrant = grant({ expires: "never" });
    const policy: PolicyFile = {
      version: 1,
      defaults: "deny",
      discoverable: [],
      clients: { bot: { tokenHash: "x", grants: [permanentGrant] } },
    };
    const updated = consumeOnceGrant(policy, "bot", permanentGrant);
    expect(updated.clients.bot?.grants).toEqual([permanentGrant]);
  });

  it("does nothing for an unknown client", () => {
    const policy: PolicyFile = { version: 1, defaults: "deny", discoverable: [], clients: {} };
    const usedGrant = grant({ expires: "once" });
    expect(consumeOnceGrant(policy, "unknown-client", usedGrant)).toBe(policy);
  });
});
