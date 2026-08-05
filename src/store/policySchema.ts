import { z } from "zod";

export const POLICY_FILE_VERSION = 1;

/** "once" is consumed after its first successful read (the policy engine
 * rewrites the grant to a spent marker). "never" means no expiry — an
 * explicit, deliberate choice, not a default. An ISO-8601 date string is
 * a normal TTL grant. */
const expirySchema = z.union([
  z.literal("once"),
  z.literal("never"),
  z.string().datetime({ offset: true }),
]);

const grantSchema = z.object({
  /** Dot-path into context.yaml: "preferences" (whole namespace) or
   * "health.allergies" (one field). A namespace-level grant covers every
   * field under it; a field-level grant covers only that field. */
  namespace: z.string().min(1),
  access: z.literal("read"),
  /** "allow" is a normal grant. "deny" is a *remembered refusal* — written
   * so the user is never re-prompted for something they already said no
   * to. Both are real policy entries, not just "allow or absent". */
  decision: z.union([z.literal("allow"), z.literal("deny")]),
  expires: expirySchema,
  grantedAt: z.string().datetime({ offset: true }),
});

export type Grant = z.infer<typeof grantSchema>;

const clientSchema = z.object({
  /** scrypt-derived hash of the per-client enrollment token — see
   * consent/token.ts. Never the raw token. */
  tokenHash: z.string().min(1),
  grants: z.array(grantSchema).default([]),
});

export type ClientPolicy = z.infer<typeof clientSchema>;

export const policyFileSchema = z.object({
  version: z.literal(1),
  /** Present for documentation/tooling parity with the plan's sketch, but
   * deliberately fixed to "deny" — see docs/threat-model.md's "deny-by-
   * default is not configurable" note. Rejecting "allow" at the schema
   * layer, not just in code that might be bypassed, is the point. */
  defaults: z.literal("deny"),
  /** Namespace/field paths `list_available` is allowed to name. Existence
   * of a namespace is itself information — see design decision #2. */
  discoverable: z.array(z.string()).default([]),
  clients: z.record(z.string(), clientSchema).default({}),
});

export type PolicyFile = z.infer<typeof policyFileSchema>;

export function emptyPolicy(): PolicyFile {
  return { version: 1, defaults: "deny", discoverable: [], clients: {} };
}
