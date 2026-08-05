import type { ContextFile, ContextValue } from "./contextSchema.js";
import { namespaceNames } from "./contextSchema.js";

/** Resolves a dot-path like "health.allergies" against context.yaml.
 * Returns undefined if the path doesn't exist — that's a distinct outcome
 * from "exists but access denied", which the caller (server layer) must
 * not conflate: a nonexistent field and a denied field should look
 * identical to the *client* (don't leak which fields exist), but the
 * server needs to tell them apart internally for accurate audit logging. */
export function lookupField(context: ContextFile, fieldPath: string): ContextValue | undefined {
  const parts = fieldPath.split(".");
  const [namespace, ...rest] = parts;
  if (!namespace || !namespaceNames(context).includes(namespace)) return undefined;

  let current: ContextValue = context[namespace] as ContextValue;
  for (const part of rest) {
    if (current === null || typeof current !== "object" || Array.isArray(current)) return undefined;
    if (!(part in current)) return undefined;
    current = current[part] as ContextValue;
  }
  return current;
}
