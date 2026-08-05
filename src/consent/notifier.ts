import notifier from "node-notifier";
import type { PendingRequest } from "./pendingQueue.js";

/** Best-effort OS notification. Notification stacks are flaky across
 * win/mac/linux and headless environments — this must never throw or
 * block the caller; the CLI (`context-firewall status`/`approve`) is the
 * guaranteed path, this is just a nicer-to-have nudge. */
export function notifyPendingRequest(request: PendingRequest): void {
  try {
    notifier.notify({
      title: "context-firewall: access request",
      message: `${request.clientName} wants to read "${request.fieldPath}"${request.reason ? ` — ${request.reason}` : ""}`,
      sound: true,
      wait: false,
    });
  } catch {
    // Notification backends are inherently unreliable (no notify-send on
    // headless Linux, permission prompts on macOS, etc.) — swallow and
    // rely on the CLI fallback, which is always printed regardless.
  }
}
