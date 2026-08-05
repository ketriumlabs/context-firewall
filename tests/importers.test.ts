import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { importChatGptExport } from "../src/importers/chatgptExport.js";
import { importClaudeMemory } from "../src/importers/claudeMemory.js";
import { contextFileSchema } from "../src/store/contextSchema.js";

const FIXTURES = fileURLToPath(new URL("./fixtures/importers", import.meta.url));

describe("importChatGptExport (golden)", () => {
  it("extracts memory strings into an imported.notes draft, dropping blanks", async () => {
    const raw = JSON.parse(await readFile(`${FIXTURES}/chatgpt-export.json`, "utf-8"));
    const draft = importChatGptExport(raw);

    expect(draft.version).toBe(1);
    expect(draft.imported).toEqual({
      _instructions: expect.stringContaining("Move each note"),
      notes: [
        "User is a vegetarian and avoids peanuts.",
        "User's favorite city to visit is Kyoto.",
      ],
    });
  });

  it("produces output that validates against the context schema", async () => {
    const raw = JSON.parse(await readFile(`${FIXTURES}/chatgpt-export.json`, "utf-8"));
    const draft = importChatGptExport(raw);
    expect(contextFileSchema.safeParse(draft).success).toBe(true);
  });

  it("handles a bare array of strings, not just the {memories: [...]} shape", () => {
    const draft = importChatGptExport(["note one", "note two"]);
    expect(draft.imported).toEqual({
      _instructions: expect.any(String),
      notes: ["note one", "note two"],
    });
  });

  it("never throws on unexpected shapes — extracts any strings found, ignores non-strings", () => {
    const draft = importChatGptExport({ totally: "unexpected", shape: 42 });
    // "unexpected" is a real string value anywhere in the structure, so it's
    // extracted (extractStrings walks the whole tree by design); the number
    // 42 is not a string and is silently skipped, not an error.
    expect(draft.imported).toMatchObject({ notes: ["unexpected"] });
  });

  it("produces an empty notes list when there are no strings anywhere in the input", () => {
    const draft = importChatGptExport({ count: 42, nested: { another: 7 } });
    expect(draft.imported).toMatchObject({ notes: [] });
  });
});

describe("importClaudeMemory (golden)", () => {
  it("extracts entries into an imported.notes draft", async () => {
    const raw = JSON.parse(await readFile(`${FIXTURES}/claude-memory.json`, "utf-8"));
    const draft = importClaudeMemory(raw);

    expect(draft.imported).toEqual({
      _instructions: expect.any(String),
      notes: [
        "User prefers window seats when flying.",
        "User's dog is named Test Dog (fake, for fixtures).",
      ],
    });
  });

  it("produces output that validates against the context schema", async () => {
    const raw = JSON.parse(await readFile(`${FIXTURES}/claude-memory.json`, "utf-8"));
    const draft = importClaudeMemory(raw);
    expect(contextFileSchema.safeParse(draft).success).toBe(true);
  });
});
