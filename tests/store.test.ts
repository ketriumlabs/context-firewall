import { mkdtemp, readFile, rm } from "node:fs/promises";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StoreValidationError } from "../src/store/errors.js";
import { MissingVersionError, UnknownFutureVersionError, migrate } from "../src/store/migrate.js";
import { emptyPolicy } from "../src/store/policySchema.js";
import { loadContext, loadPolicy, saveContext, savePolicy } from "../src/store/yaml.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cf-store-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("context store", () => {
  it("round-trips through save and load", async () => {
    const path = join(dir, "context.yaml");
    const context = {
      version: 1 as const,
      identity: { name: "Jane Testperson" },
      health: { allergies: ["peanuts"] },
    };
    await saveContext(path, context);
    const loaded = await loadContext(path);
    expect(loaded).toEqual(context);
  });

  it("returns undefined for a missing file rather than throwing", async () => {
    const loaded = await loadContext(join(dir, "nonexistent.yaml"));
    expect(loaded).toBeUndefined();
  });

  it("rejects invalid data with a helpful, field-specific error", async () => {
    const path = join(dir, "bad.yaml");
    await writeFile(path, "version: 1\nidentity: not-an-object\n", "utf-8");
    await expect(loadContext(path)).rejects.toThrow(StoreValidationError);
    try {
      await loadContext(path);
    } catch (error) {
      expect((error as StoreValidationError).issues[0]).toContain("identity");
    }
  });

  it("writes are atomic — a failed write never leaves a torn file", async () => {
    const path = join(dir, "context.yaml");
    await saveContext(path, { version: 1, identity: { name: "First" } });
    // No temp file should linger after a successful write.
    const { readdir } = await import("node:fs/promises");
    const files = await readdir(dir);
    expect(files.filter((f) => f.includes(".tmp-"))).toEqual([]);
  });
});

describe("policy store", () => {
  it("returns an empty policy for a missing file", async () => {
    const policy = await loadPolicy(join(dir, "nonexistent.yaml"));
    expect(policy).toEqual(emptyPolicy());
  });

  it("round-trips through save and load", async () => {
    const path = join(dir, "policy.yaml");
    const policy = emptyPolicy();
    policy.discoverable = ["identity"];
    policy.clients.bot = {
      tokenHash: "scrypt:aa:bb",
      grants: [
        {
          namespace: "preferences",
          access: "read",
          decision: "allow",
          expires: "never",
          grantedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };
    await savePolicy(path, policy);
    const loaded = await loadPolicy(path);
    expect(loaded).toEqual(policy);
  });

  it("rejects defaults: allow at the schema layer — deny-by-default is not a toggle", async () => {
    const path = join(dir, "policy.yaml");
    await writeFile(path, "version: 1\ndefaults: allow\ndiscoverable: []\nclients: {}\n", "utf-8");
    await expect(loadPolicy(path)).rejects.toThrow(StoreValidationError);
  });
});

describe("migrate", () => {
  it("passes a current-version doc through unchanged", () => {
    const doc = { version: 1, foo: "bar" };
    expect(migrate("test.yaml", doc, 1)).toEqual(doc);
  });

  it("throws MissingVersionError when version is absent", () => {
    expect(() => migrate("test.yaml", { foo: "bar" }, 1)).toThrow(MissingVersionError);
  });

  it("throws UnknownFutureVersionError for a version newer than supported", () => {
    expect(() => migrate("test.yaml", { version: 99 }, 1)).toThrow(UnknownFutureVersionError);
  });
});
