import type { ZodError } from "zod";

export class StoreValidationError extends Error {
  constructor(
    public readonly filePath: string,
    public readonly issues: string[],
  ) {
    super(`${filePath} failed validation:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
    this.name = "StoreValidationError";
  }
}

/** Turns a ZodError into plain-English lines: "field 'health.allergies':
 * expected array, got string" instead of a raw Zod issue dump — the plan's
 * M1 DoD is specifically "schema validation errors are actually helpful." */
export function formatZodError(error: ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
    return `field '${path}': ${issue.message}`;
  });
}
