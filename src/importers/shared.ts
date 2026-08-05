import type { ContextFile } from "../store/contextSchema.js";

/** Both importers produce the same shape: a single "imported" namespace
 * holding raw text snippets, ordered, with an obvious editing prompt for
 * each. This is intentionally NOT smart categorization — inferring that a
 * memory string is "health" vs. "finance" vs. "preferences" reliably is
 * out of scope for a draft the plan explicitly says the user edits by
 * hand. Getting a real category wrong silently (e.g. filing a salary
 * figure under "preferences") would be worse than not guessing at all. */
export function draftFromSnippets(snippets: string[]): ContextFile {
  return {
    version: 1,
    imported: {
      _instructions:
        "Move each note below into the right namespace (identity, preferences, health, finance, ...) and delete this block when done.",
      notes: snippets,
    },
  };
}

export function extractStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length > 0) out.push(trimmed);
  } else if (Array.isArray(value)) {
    for (const item of value) extractStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) extractStrings(item, out);
  }
  return out;
}
