import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { LedgerSinkConfig } from "../audit/ledgerSink.js";
import { loadPolicy } from "../store/yaml.js";
import { UnauthorizedError, resolveClientFromToken } from "./auth.js";
import {
  type HandlerDeps,
  handleGetContext,
  handleListAvailable,
  handleRequestAccess,
} from "./handlers.js";

export interface CreateServerOptions {
  contextPath: string;
  policyPath: string;
  pendingPath: string;
  auditPath: string;
  token: string;
  ledger?: LedgerSinkConfig;
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export async function createServer(options: CreateServerOptions): Promise<McpServer> {
  const policy = await loadPolicy(options.policyPath);
  const clientName = resolveClientFromToken(policy, options.token);
  if (!clientName) throw new UnauthorizedError();

  const deps: HandlerDeps = {
    contextPath: options.contextPath,
    policyPath: options.policyPath,
    pendingPath: options.pendingPath,
    auditPath: options.auditPath,
    clientName,
    ...(options.ledger ? { ledger: options.ledger } : {}),
  };

  const server = new McpServer({ name: "context-firewall", version: "0.1.0" });

  server.registerTool(
    "get_context",
    {
      description:
        "Read a field from the user's personal context, e.g. 'preferences.diet' or 'health.allergies'. " +
        "Returns the value if granted, a denial notice, or instructions to request access.",
      inputSchema: {
        field: z.string().describe('Dot-path, e.g. "preferences" or "health.allergies"'),
      },
    },
    async ({ field }) => {
      const result = await handleGetContext(deps, field);
      return textResult(result.text);
    },
  );

  server.registerTool(
    "list_available",
    {
      description:
        "List which namespaces of context exist and are discoverable to you (not their contents).",
      inputSchema: {},
    },
    async () => {
      const result = await handleListAvailable(deps);
      return textResult(
        result.namespaces.length > 0
          ? result.namespaces.join(", ")
          : "(nothing discoverable to you)",
      );
    },
  );

  server.registerTool(
    "request_access",
    {
      description: "Ask the human to grant you access to a context field you don't currently have.",
      inputSchema: {
        field: z.string().describe("Dot-path of the field you want"),
        reason: z.string().optional().describe("Why you're asking — shown to the human"),
      },
    },
    async ({ field, reason }) => {
      const result = await handleRequestAccess(deps, field, reason);
      return textResult(result.text);
    },
  );

  return server;
}

export async function serve(options: CreateServerOptions): Promise<void> {
  const server = await createServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
