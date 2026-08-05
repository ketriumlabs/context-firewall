export {
  contextFileSchema,
  namespaceNames,
  CONTEXT_FILE_VERSION,
  type ContextFile,
  type ContextValue,
} from "./store/contextSchema.js";
export {
  policyFileSchema,
  emptyPolicy,
  POLICY_FILE_VERSION,
  type PolicyFile,
  type ClientPolicy,
  type Grant,
} from "./store/policySchema.js";
export { loadContext, saveContext, loadPolicy, savePolicy } from "./store/yaml.js";
export { lookupField } from "./store/lookup.js";
export {
  resolveAccess,
  discoverableNamespaces,
  consumeOnceGrant,
  covers,
  isExpired,
  type AccessDecision,
} from "./policy/engine.js";
export {
  handleGetContext,
  handleListAvailable,
  handleRequestAccess,
  type HandlerDeps,
  type ServerPaths,
} from "./server/handlers.js";
export { applyConsentDecision, type ConsentChoice } from "./consent/decide.js";
export { generateToken, hashToken, verifyToken } from "./consent/token.js";
export {
  addPending,
  loadPending,
  removePending,
  savePending,
  type PendingRequest,
} from "./consent/pendingQueue.js";
export { resolveClientFromToken, UnauthorizedError } from "./server/auth.js";
export { createServer, serve, type CreateServerOptions } from "./server/server.js";
