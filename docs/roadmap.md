# Roadmap

## Shipped in v0.1.0

Local MCP server (stdio) with `get_context`/`list_available`/`request_access`,
a deny-by-default policy engine (TTL grants, discoverability, property-
tested), a file-based consent queue with OS notification + CLI
approve/deny, atomic YAML store with schema validation and a migration
scaffold, a JSONL audit log with an optional agent-activity-ledger sink
(contract-tested against the pinned `agent-event.v0.json` schema),
ChatGPT/Claude-memory importers, and the `context-firewall` CLI
(`init | enroll | serve | status | approve | deny | import`).

Verified with a real `@modelcontextprotocol/sdk` client in-process
(`tests/mcp-integration.test.ts`) and manually against a live CLI session
walking through the exact restaurant-agent demo: allergies granted once
and consumed, salary never touched.

## Post-launch (from plan.md)

- **Encryption-at-rest via OS keychain** — the tracked v0.2 flagship. See
  [`docs/threat-model.md`](threat-model.md) for why plaintext YAML is
  today's deliberate tradeoff and what changes once this ships.
- More importers (Gemini, local notes formats).
- Grant expiry notifications (a heads-up before a TTL grant lapses, not
  just silent expiry).
- Policy dry-run: `context-firewall dry-run <client>` — "what would agent
  X see right now?" A good demo command as much as a debugging one.
- HTTP transport, for remote-but-still-yours setups (self-hosted, not a
  hosted service — see the non-goals in the README).
- Watch HCP/`open-context` standardization and converge if something real
  lands — see [`docs/format.md`](format.md)'s taxonomy section.

## Deferred, not built in this pass

**`docs/clients/`** beyond the single Claude Code doc shipped — full
per-client compatibility notes for the top 3-5 MCP clients are seeded as
`good first issue` (see `.github/ISSUE_TEMPLATE/client_compat.yml`) rather
than guessed at without access to test against each client directly.

**Demo GIF** — the README's demo section describes the exact terminal
session to record; the actual recording is a fast-follow, not a blocker
for anything functional.

**Maintenance policy:** weekly triage; data-leak/policy-bypass reports are
HIGH per SECURITY.md.
