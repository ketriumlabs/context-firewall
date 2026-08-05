import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { atomicWriteFile } from "./atomic.js";
import { CONTEXT_FILE_VERSION, type ContextFile, contextFileSchema } from "./contextSchema.js";
import { StoreValidationError, formatZodError } from "./errors.js";
import { migrate } from "./migrate.js";
import {
  POLICY_FILE_VERSION,
  type PolicyFile,
  emptyPolicy,
  policyFileSchema,
} from "./policySchema.js";

async function loadYamlDoc(path: string): Promise<Record<string, unknown> | undefined> {
  if (!existsSync(path)) return undefined;
  const text = await readFile(path, "utf-8");
  const doc = parseYaml(text);
  if (doc === null || typeof doc !== "object") {
    throw new StoreValidationError(path, ["file does not contain a YAML mapping at the top level"]);
  }
  return doc as Record<string, unknown>;
}

export async function loadContext(path: string): Promise<ContextFile | undefined> {
  const doc = await loadYamlDoc(path);
  if (!doc) return undefined;
  const migrated = migrate(path, doc, CONTEXT_FILE_VERSION);
  const result = contextFileSchema.safeParse(migrated);
  if (!result.success) {
    throw new StoreValidationError(path, formatZodError(result.error));
  }
  return result.data as ContextFile;
}

export async function saveContext(path: string, context: ContextFile): Promise<void> {
  const result = contextFileSchema.safeParse(context);
  if (!result.success) {
    throw new StoreValidationError(path, formatZodError(result.error));
  }
  await atomicWriteFile(path, stringifyYaml(result.data));
}

export async function loadPolicy(path: string): Promise<PolicyFile> {
  const doc = await loadYamlDoc(path);
  if (!doc) return emptyPolicy();
  const migrated = migrate(path, doc, POLICY_FILE_VERSION);
  const result = policyFileSchema.safeParse(migrated);
  if (!result.success) {
    throw new StoreValidationError(path, formatZodError(result.error));
  }
  return result.data;
}

export async function savePolicy(path: string, policy: PolicyFile): Promise<void> {
  const result = policyFileSchema.safeParse(policy);
  if (!result.success) {
    throw new StoreValidationError(path, formatZodError(result.error));
  }
  await atomicWriteFile(path, stringifyYaml(result.data));
}
