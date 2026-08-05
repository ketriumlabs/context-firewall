import { verifyToken } from "../consent/token.js";
import type { PolicyFile } from "../store/policySchema.js";

/**
 * Identity here is established once, at process start, from a token the
 * client's MCP config passes via environment variable — NOT from any
 * protocol-level "client name" field, which is claimed by the client and
 * unverifiable (see docs/threat-model.md, design decision #1). Each
 * MCP client gets its own token and therefore spawns its own server
 * process; there is no per-request "which client is this" ambiguity
 * because the whole process only ever answers as one resolved identity.
 */
export function resolveClientFromToken(policy: PolicyFile, token: string): string | undefined {
  for (const [clientName, client] of Object.entries(policy.clients)) {
    if (verifyToken(token, client.tokenHash)) return clientName;
  }
  return undefined;
}

export class UnauthorizedError extends Error {
  constructor() {
    super(
      "No enrolled client matches this token. Run `context-firewall enroll <name>` and put the " +
        "printed token in this client's MCP config env as CONTEXT_FIREWALL_TOKEN.",
    );
    this.name = "UnauthorizedError";
  }
}
