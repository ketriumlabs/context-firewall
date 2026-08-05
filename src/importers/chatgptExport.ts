import type { ContextFile } from "../store/contextSchema.js";
import { draftFromSnippets, extractStrings } from "./shared.js";

/** Accepts either ChatGPT's "Manage memories" export shape
 * (`{ memories: [{ content: string }, ...] }` or `{ memories: string[] }`)
 * or a bare array of strings — the export format has shifted before and
 * will again, so this deliberately extracts every string it finds rather
 * than asserting one rigid shape and breaking on the next UI change. */
export function importChatGptExport(raw: unknown): ContextFile {
  const source =
    raw && typeof raw === "object" && "memories" in raw
      ? (raw as { memories: unknown }).memories
      : raw;
  const snippets = extractStrings(source);
  return draftFromSnippets(snippets);
}
