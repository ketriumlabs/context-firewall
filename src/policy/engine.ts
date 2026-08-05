import type { ClientPolicy, Grant, PolicyFile } from "../store/policySchema.js";

export type AccessDecision =
  | { kind: "allow"; grant: Grant }
  | { kind: "deny"; grant: Grant }
  | { kind: "no-grant" };

/** True if `namespace` (a grant's scope, e.g. "health" or "health.allergies")
 * covers `fieldPath` (the field being requested). A namespace-level grant
 * covers every field beneath it; a field-level grant covers only itself.
 * The reverse never holds — a grant on "health.allergies" must not cover
 * "health" or "health.conditions". */
export function covers(namespace: string, fieldPath: string): boolean {
  return namespace === fieldPath || fieldPath.startsWith(`${namespace}.`);
}

function specificity(namespace: string): number {
  return namespace.length;
}

export function isExpired(grant: Grant, now: Date): boolean {
  if (grant.expires === "never" || grant.expires === "once") return false;
  return new Date(grant.expires).getTime() <= now.getTime();
}

/**
 * The core trust decision: given a client's policy and the field being
 * requested, what happens? Deny-by-default is structural here, not a
 * fallback branch that could be forgotten — "no-grant" is the ONLY
 * possible result when nothing matches, and the caller (the MCP server)
 * is the one place that turns "no-grant" into a redacted-stub response
 * plus a consent-queue entry. This function never returns raw context
 * data and never has a "just allow it" escape hatch.
 */
export function resolveAccess(
  clientPolicy: ClientPolicy | undefined,
  fieldPath: string,
  now: Date = new Date(),
): AccessDecision {
  if (!clientPolicy) return { kind: "no-grant" };

  const candidates = clientPolicy.grants.filter(
    (grant) => covers(grant.namespace, fieldPath) && !isExpired(grant, now),
  );
  if (candidates.length === 0) return { kind: "no-grant" };

  // Most specific match wins; ties broken by most recently granted.
  const winner = candidates.reduce((best, candidate) => {
    const bestSpecificity = specificity(best.namespace);
    const candidateSpecificity = specificity(candidate.namespace);
    if (candidateSpecificity !== bestSpecificity) {
      return candidateSpecificity > bestSpecificity ? candidate : best;
    }
    return new Date(candidate.grantedAt) > new Date(best.grantedAt) ? candidate : best;
  });

  return winner.decision === "allow"
    ? { kind: "allow", grant: winner }
    : { kind: "deny", grant: winner };
}

/** Namespace names `list_available` is allowed to name for this client.
 * Only ever returns entries actually present in `policy.discoverable` —
 * this is the function under the plan's "test this one hard" instruction,
 * so it deliberately does nothing clever: no partial matches, no
 * namespace names inferred from grants, nothing derived from context.yaml
 * that isn't also explicitly in the discoverable list. */
export function discoverableNamespaces(
  policy: PolicyFile,
  availableNamespaces: string[],
): string[] {
  const discoverableSet = new Set(policy.discoverable);
  return availableNamespaces.filter((name) => discoverableSet.has(name));
}

/** Removes a consumed "once" grant after a successful read. Returns a new
 * PolicyFile — callers persist it. Only removes the exact grant that was
 * used (matched by object identity via namespace+grantedAt), never a
 * broader match, so consuming one once-grant can't accidentally clear a
 * sibling grant with the same namespace string from an earlier request. */
export function consumeOnceGrant(
  policy: PolicyFile,
  clientName: string,
  usedGrant: Grant,
): PolicyFile {
  if (usedGrant.expires !== "once") return policy;
  const client = policy.clients[clientName];
  if (!client) return policy;

  const remaining = client.grants.filter(
    (g) =>
      !(
        g.namespace === usedGrant.namespace &&
        g.grantedAt === usedGrant.grantedAt &&
        g.expires === "once"
      ),
  );

  return {
    ...policy,
    clients: {
      ...policy.clients,
      [clientName]: { ...client, grants: remaining },
    },
  };
}
