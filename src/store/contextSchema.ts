import { z } from "zod";

/** A context value is arbitrary JSON — strings, numbers, booleans, null,
 * or nested arrays/objects (e.g. health.allergies is a string array). */
export type ContextValue =
  | string
  | number
  | boolean
  | null
  | ContextValue[]
  | { [key: string]: ContextValue };

const contextValueSchema: z.ZodType<ContextValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(contextValueSchema),
    z.record(z.string(), contextValueSchema),
  ]),
);

const namespaceSchema = z.record(z.string(), contextValueSchema);

export const CONTEXT_FILE_VERSION = 1;

export const contextFileSchema = z
  .object({
    version: z.literal(1),
  })
  .catchall(namespaceSchema);

// Written by hand rather than z.infer<typeof contextFileSchema>: zod's
// catchall() + a literal `version` field produces an inferred type TS
// can't reconcile with a plain object literal at the call site ("Property
// 'version' is incompatible with index signature"), even though the
// runtime validation is completely correct. The index signature's value
// type includes the literal `1` specifically so `version: 1` itself
// satisfies it — every OTHER key is still meant to be a namespace record;
// see namespaceNames()/lookupField(), which are the only code that reads
// keys back out and already exclude "version" before touching a value.
export interface ContextFile {
  version: 1;
  [namespace: string]: Record<string, ContextValue> | 1;
}

/** Namespace names are validated separately from the record schema so
 * error messages can say "namespace 'heatlh' — did you mean 'health'?"
 * rather than a generic Zod dump; see store/errors.ts. */
export function namespaceNames(context: ContextFile): string[] {
  return Object.keys(context).filter((key) => key !== "version");
}
