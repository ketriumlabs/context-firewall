#!/usr/bin/env node
// Regenerates schemas/*.json from the zod schemas in src/store/. Run after
// changing either schema: node scripts/generate-json-schemas.mjs
// Requires a build first (imports from dist/).

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zodToJsonSchema } from "zod-to-json-schema";
import { contextFileSchema, policyFileSchema } from "../dist/index.js";

const contextSchema = zodToJsonSchema(contextFileSchema, {
  name: "ContextFile",
  $refStrategy: "none",
});
const policySchema = zodToJsonSchema(policyFileSchema, {
  name: "PolicyFile",
  $refStrategy: "none",
});

const contextPath = fileURLToPath(new URL("../schemas/context.schema.json", import.meta.url));
const policyPath = fileURLToPath(new URL("../schemas/policy.schema.json", import.meta.url));

writeFileSync(contextPath, `${JSON.stringify(contextSchema, null, 2)}\n`, "utf-8");
writeFileSync(policyPath, `${JSON.stringify(policySchema, null, 2)}\n`, "utf-8");

console.log(`Wrote ${contextPath}`);
console.log(`Wrote ${policyPath}`);
