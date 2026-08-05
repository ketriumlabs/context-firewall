import { homedir } from "node:os";
import { join } from "node:path";

export function defaultDataDir(): string {
  return process.env.CONTEXT_FIREWALL_HOME ?? join(homedir(), ".context-firewall");
}

export interface DataPaths {
  contextPath: string;
  policyPath: string;
  pendingPath: string;
  auditPath: string;
}

export function resolvePaths(dataDir: string = defaultDataDir()): DataPaths {
  return {
    contextPath: join(dataDir, "context.yaml"),
    policyPath: join(dataDir, "policy.yaml"),
    pendingPath: join(dataDir, "pending.json"),
    auditPath: join(dataDir, "log.jsonl"),
  };
}
