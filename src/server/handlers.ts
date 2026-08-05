import { type LedgerSinkConfig, forwardToLedger } from "../audit/ledgerSink.js";
import { type AuditEntry, appendAuditEntry, makeAuditEntry } from "../audit/log.js";
import { notifyPendingRequest } from "../consent/notifier.js";
import { addPending } from "../consent/pendingQueue.js";
import { discoverableNamespaces, resolveAccess } from "../policy/engine.js";
import { consumeOnceGrant } from "../policy/engine.js";
import { namespaceNames } from "../store/contextSchema.js";
import { lookupField } from "../store/lookup.js";
import { loadContext, loadPolicy, savePolicy } from "../store/yaml.js";

export interface ServerPaths {
  contextPath: string;
  policyPath: string;
  pendingPath: string;
  auditPath: string;
}

export interface HandlerDeps extends ServerPaths {
  clientName: string;
  ledger?: LedgerSinkConfig;
  now?: () => Date;
}

async function record(deps: HandlerDeps, entry: AuditEntry): Promise<void> {
  await appendAuditEntry(deps.auditPath, entry);
  if (deps.ledger) await forwardToLedger(deps.ledger, entry);
}

export async function handleGetContext(
  deps: HandlerDeps,
  fieldPath: string,
): Promise<{ status: "allowed" | "denied" | "no-grant"; text: string }> {
  const now = deps.now?.() ?? new Date();
  const [context, policy] = await Promise.all([
    loadContext(deps.contextPath),
    loadPolicy(deps.policyPath),
  ]);

  const decision = resolveAccess(policy.clients[deps.clientName], fieldPath, now);

  if (decision.kind === "no-grant") {
    await record(deps, makeAuditEntry(deps.clientName, fieldPath, "no-grant", undefined, now));
    return {
      status: "no-grant",
      text: `No grant for "${fieldPath}". Call request_access("${fieldPath}", reason) to ask for it.`,
    };
  }

  if (decision.kind === "deny") {
    await record(deps, makeAuditEntry(deps.clientName, fieldPath, "denied", undefined, now));
    return { status: "denied", text: `Access to "${fieldPath}" was denied.` };
  }

  // decision.kind === "allow"
  if (decision.grant.expires === "once") {
    const updated = consumeOnceGrant(policy, deps.clientName, decision.grant);
    await savePolicy(deps.policyPath, updated);
  }

  const value = context ? lookupField(context, fieldPath) : undefined;
  await record(
    deps,
    makeAuditEntry(
      deps.clientName,
      fieldPath,
      "allowed",
      value === undefined ? "field not found" : undefined,
      now,
    ),
  );

  if (value === undefined) {
    return {
      status: "allowed",
      text: `Access to "${fieldPath}" is granted, but that field does not exist.`,
    };
  }
  return { status: "allowed", text: JSON.stringify(value) };
}

export async function handleListAvailable(deps: HandlerDeps): Promise<{ namespaces: string[] }> {
  const [context, policy] = await Promise.all([
    loadContext(deps.contextPath),
    loadPolicy(deps.policyPath),
  ]);
  const available = context ? namespaceNames(context) : [];
  return { namespaces: discoverableNamespaces(policy, available) };
}

export async function handleRequestAccess(
  deps: HandlerDeps,
  fieldPath: string,
  reason: string | undefined,
): Promise<{ status: "already-allowed" | "already-denied" | "pending"; text: string }> {
  const now = deps.now?.() ?? new Date();
  const policy = await loadPolicy(deps.policyPath);
  const decision = resolveAccess(policy.clients[deps.clientName], fieldPath, now);

  if (decision.kind === "allow") {
    return { status: "already-allowed", text: `"${fieldPath}" is already granted.` };
  }
  if (decision.kind === "deny") {
    return { status: "already-denied", text: `"${fieldPath}" was already refused. Not re-asking.` };
  }

  const request = await addPending(deps.pendingPath, deps.clientName, fieldPath, reason, now);
  notifyPendingRequest(request);
  await record(
    deps,
    makeAuditEntry(deps.clientName, fieldPath, "no-grant", "request_access called", now),
  );

  return {
    status: "pending",
    text: `Requested access to "${fieldPath}". Waiting for a human to run "context-firewall approve ${request.id}".`,
  };
}
