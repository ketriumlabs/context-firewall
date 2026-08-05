import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { atomicWriteFile } from "../store/atomic.js";

const pendingRequestSchema = z.object({
  id: z.string(),
  clientName: z.string(),
  fieldPath: z.string(),
  reason: z.string().optional(),
  requestedAt: z.string().datetime({ offset: true }),
});

export type PendingRequest = z.infer<typeof pendingRequestSchema>;

const pendingFileSchema = z.array(pendingRequestSchema);

/**
 * The pending queue is a plain JSON file, not in-memory state — so
 * `approve`/`deny` work from a second terminal, and a crash between
 * "wrote pending" and "human decided" leaves the request sitting there,
 * re-promptable, rather than silently granting or losing it. There is no
 * code path that turns a pending entry into a grant except the explicit
 * decide() call in consent/decide.ts.
 */
export async function loadPending(path: string): Promise<PendingRequest[]> {
  if (!existsSync(path)) return [];
  const text = await readFile(path, "utf-8");
  if (text.trim() === "") return [];
  const parsed = pendingFileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    throw new Error(`${path} is corrupt: ${parsed.error.message}`);
  }
  return parsed.data;
}

export async function savePending(path: string, requests: PendingRequest[]): Promise<void> {
  await atomicWriteFile(path, `${JSON.stringify(requests, null, 2)}\n`);
}

/** Adds a request unless an identical (client, field) request is already
 * pending — re-asking for the same thing doesn't create a duplicate
 * notification storm. Returns the request (new or the existing duplicate). */
export async function addPending(
  path: string,
  clientName: string,
  fieldPath: string,
  reason: string | undefined,
  now: Date = new Date(),
): Promise<PendingRequest> {
  const existing = await loadPending(path);
  const duplicate = existing.find((r) => r.clientName === clientName && r.fieldPath === fieldPath);
  if (duplicate) return duplicate;

  const request: PendingRequest = {
    id: `${clientName}:${fieldPath}:${now.getTime()}`,
    clientName,
    fieldPath,
    ...(reason ? { reason } : {}),
    requestedAt: now.toISOString(),
  };
  await savePending(path, [...existing, request]);
  return request;
}

export async function removePending(path: string, id: string): Promise<void> {
  const existing = await loadPending(path);
  await savePending(
    path,
    existing.filter((r) => r.id !== id),
  );
}
