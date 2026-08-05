import type { AuditEntry } from "./log.js";

export interface LedgerSinkConfig {
  url: string;
  apiKey: string;
  agentName?: string;
  timeout?: number;
}

const OUTCOME_VERB: Record<AuditEntry["outcome"], string> = {
  allowed: "Read context field",
  denied: "Denied context field read (remembered refusal)",
  "no-grant": "Requested context field access (pending consent)",
  "consent-decided": "Consent decision recorded",
};

/** Forwards audit entries to agent-activity-ledger as agent-event.v0
 * records, so "what did agents ask about me" (this project) joins "what
 * did agents do" (the ledger) in one timeline. Payload shape is pinned to
 * schema/agent-event.v0.json and contract-tested — see
 * tests/fixtures/agent-event.v0.json. */
export async function forwardToLedger(config: LedgerSinkConfig, entry: AuditEntry): Promise<void> {
  const payload = {
    ts: entry.ts,
    actor: { agent: config.agentName ?? "context-firewall" },
    action: { type: "custom", verb: `${OUTCOME_VERB[entry.outcome]}: ${entry.fieldPath}` },
    source: { integration: "context-firewall", version: "0.1.0" },
    ...(entry.clientName ? { target: entry.clientName } : {}),
  };

  try {
    await fetch(`${config.url.replace(/\/+$/, "")}/v1/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.timeout ?? 5000),
    });
  } catch {
    // Ledger forwarding must never break a context request — the local
    // JSONL log (audit/log.ts) is the source of truth regardless.
  }
}
