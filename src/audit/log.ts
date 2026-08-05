import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export type AuditOutcome = "allowed" | "denied" | "no-grant" | "consent-decided";

export interface AuditEntry {
  ts: string;
  clientName: string;
  fieldPath: string;
  outcome: AuditOutcome;
  detail?: string;
}

/**
 * Append-only JSONL log — every request, granted or not, gets a line.
 * Appends are not "atomic" the way the YAML store's writes are (a torn
 * final line on a hard crash is a real if rare possibility with plain
 * append), but that's the accepted tradeoff for an audit log: never
 * losing history to a rewrite matters more than perfect atomicity on the
 * last line, and a torn trailing line is self-evident (invalid JSON) and
 * skippable on read, not corrupting.
 */
export async function appendAuditEntry(path: string, entry: AuditEntry): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, `${JSON.stringify(entry)}\n`, "utf-8");
}

export function makeAuditEntry(
  clientName: string,
  fieldPath: string,
  outcome: AuditOutcome,
  detail?: string,
  now: Date = new Date(),
): AuditEntry {
  return { ts: now.toISOString(), clientName, fieldPath, outcome, ...(detail ? { detail } : {}) };
}
