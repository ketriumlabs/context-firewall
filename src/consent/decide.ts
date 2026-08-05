import type { ClientPolicy, Grant, PolicyFile } from "../store/policySchema.js";

export type ConsentChoice =
  | { kind: "once" }
  | { kind: "always"; ttlDays: number }
  | { kind: "never" };

function grantFor(fieldPath: string, choice: ConsentChoice, now: Date): Grant {
  const grantedAt = now.toISOString();
  if (choice.kind === "never") {
    return { namespace: fieldPath, access: "read", decision: "deny", expires: "never", grantedAt };
  }
  if (choice.kind === "once") {
    return { namespace: fieldPath, access: "read", decision: "allow", expires: "once", grantedAt };
  }
  const expires = new Date(now.getTime() + choice.ttlDays * 24 * 60 * 60 * 1000).toISOString();
  return { namespace: fieldPath, access: "read", decision: "allow", expires, grantedAt };
}

/**
 * Applies a human's once/always/never decision to the policy, appending a
 * new grant. This is the ONLY function in the codebase that turns a
 * pending request into a grant — see consent/pendingQueue.ts's docstring.
 * Requires the client to already be enrolled (have a tokenHash); throws
 * otherwise, since a grant for an unenrolled client could never be
 * exercised anyway (no token to authenticate the connection).
 */
export function applyConsentDecision(
  policy: PolicyFile,
  clientName: string,
  fieldPath: string,
  choice: ConsentChoice,
  now: Date = new Date(),
): { policy: PolicyFile; grant: Grant } {
  const client: ClientPolicy | undefined = policy.clients[clientName];
  if (!client) {
    throw new Error(
      `client "${clientName}" is not enrolled — run "context-firewall enroll ${clientName}" first`,
    );
  }

  const grant = grantFor(fieldPath, choice, now);
  const updatedClient: ClientPolicy = { ...client, grants: [...client.grants, grant] };

  return {
    policy: { ...policy, clients: { ...policy.clients, [clientName]: updatedClient } },
    grant,
  };
}
