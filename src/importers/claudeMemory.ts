import type { ContextFile } from "../store/contextSchema.js";
import { draftFromSnippets, extractStrings } from "./shared.js";

/** Accepts Claude's memory export shape (`{ entries: [...] }` or a bare
 * array/object of memory text) — same "extract every string" approach as
 * the ChatGPT importer, for the same reason: export shapes drift. */
export function importClaudeMemory(raw: unknown): ContextFile {
  const source =
    raw && typeof raw === "object" && "entries" in raw
      ? (raw as { entries: unknown }).entries
      : raw;
  const snippets = extractStrings(source);
  return draftFromSnippets(snippets);
}
