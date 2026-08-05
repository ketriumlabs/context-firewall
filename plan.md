# Context Firewall (Agent Passport, pivoted) — plan.md

**Verdict:** ⚠️ Pivot — join momentum, don't invent. Risk: Med-High. Effort-to-payoff: Good after pivot.

**One-liner (original):** Invent a signed portable "this is me" file.
**One-liner (pivoted):** Build the privacy layer for the portable-context movement that's already forming.

## Pressure test

- **Prior art — meaningful:** Stanford Digital Economy Lab has published on a "unified Human Context Protocol" — academic weight is behind this exact concept. Several small open-source projects exist: `open-context` (portable AI memory, ~10 stars, functional, ChatGPT-import-focused), `personal-context-manager`, `un2-context`, OpenContext (coding-agent context store). None has won; all are early.
- **What this means:** The idea is validated, but "invent the spec" has the same standards-fight problem as the manifest idea, with a heavier chicken-and-egg (every AI product must adopt it for it to matter). The existing projects also reveal what's *actually* missing: none found does **field-level privacy and consent** — the "share my allergies with the restaurant agent but not my salary" part of the original pitch.
- **The pivoted gap:** A **context firewall**: a local MCP server that holds a personal context file and answers agents' questions about you *through a policy* — per-agent, per-field grants, full request log. Not asking the world to adopt a format; shipping a tool that works today with any MCP-capable agent.
- **Risks:** MCP-only limits reach (acceptable — MCP is the de facto standard in 2026); people are rightly nervous about centralizing their personal data (mitigate: local-only, plaintext-auditable storage).
- **Positioning:** Build the firewall, adopt/extend an existing context format rather than inventing one. Cite the Stanford HCP work in the README — borrowing academic legitimacy beats competing with it.

## Product scope

### MVP (v0.1.0)

- Local MCP server (stdio) holding `context.yaml` (namespaced personal context) + `policy.yaml` (per-client, per-namespace grants with TTL).
- MCP tools: `get_context(field)` → value / redacted stub / consent-pending; `list_available` → namespaces this client may see exist; `request_access(field, reason)` → triggers consent flow.
- **Consent UX:** ungranted request → OS notification + CLI prompt → one-tap **once / always (TTL) / never**; decision written to policy.
- Every request logged locally (JSONL) and optionally forwarded to agent-activity-ledger.
- Importers: ChatGPT export and Claude memory → draft `context.yaml` the user edits by hand.
- Demo mode: fake profile + scripted "restaurant-booking agent" that gets allergies and is refused salary.

### Non-goals (v0.1)

Sync/cloud anything, multi-user, encryption-at-rest (file permissions + honesty in v0.1 — README says exactly this; OS-keychain-wrapped key is the tracked v0.2 issue), non-MCP integrations, inventing a context schema standard, mobile.

## Design decisions that matter

1. **Identity of clients.** MCP gives a client name at initialize; that's *claimed*, not proven. v0.1 policy keys on client name + a per-client token minted at setup (`context-firewall enroll "claude-code"` → token pasted into that client's MCP config env). Honest limitation: a local malicious process can impersonate — this is a consent/organization tool, not a sandbox. Threat model doc states it plainly.
2. **Deny-by-default.** No namespace is readable without a grant. `list_available` only reveals namespace *names* the policy allows to be discoverable — existence of a `health:` namespace is itself information.
3. **The files are the UI.** `context.yaml` and `policy.yaml` are human-first: commented, ordered, diffable, safe to back up in a private git repo. No database. Anyone can audit exactly what exists and who can see it with `cat`.
4. **Adopt, don't invent:** namespace layout starts from the field categories in the existing open-context projects and the Stanford HCP paper's taxonomy; documented mapping in `docs/format.md`. If a real standard emerges, converge on it.

```yaml
# context.yaml (sketch)
identity:    { name: "...", city: "Bengaluru" }
preferences: { diet: vegetarian, seat: window }
health:      { allergies: [peanuts] }
finance:     { salary: ... }          # exists, but nobody gets it by default

# policy.yaml (sketch)
clients:
  claude-code:
    token_hash: "argon2:..."
    grants:
      - { namespace: preferences, access: read, expires: 2026-12-31 }
      - { namespace: health.allergies, access: read, expires: session }
defaults: deny
discoverable: [identity, preferences]
```

## Architecture

```
 MCP client (any agent) ──stdio──▶ context-firewall serve
                                    ├─ policy engine (deny-by-default, TTL, per-field)
                                    ├─ consent broker ──▶ OS notification + pending queue
                                    │                     └─ context-firewall approve|deny (CLI)
                                    ├─ store: ~/.context-firewall/{context,policy}.yaml
                                    ├─ audit log: log.jsonl (append-only)
                                    └─ optional ledger sink (agent-event.v0 POST)
```

Single package, no daemon beyond the MCP server process itself; the consent queue is a file, so approvals work even from a second terminal.

## Tech stack

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript, Node 20+, ESM | `@modelcontextprotocol/sdk` (TS) is the reference MCP implementation; npx install path for every MCP-capable client |
| MCP | official `@modelcontextprotocol/sdk`, stdio transport | Meet clients where they are |
| Config | YAML via `yaml` package, schemas validated with zod (JSON Schema published for editors) | Human-first files with real validation errors |
| Notifications | `node-notifier` (win/mac/linux) + always-works CLI fallback | Notification stacks are flaky; CLI prompt is the guarantee |
| Packaging | single npm package `context-firewall`, bin + npx-first | `npx context-firewall init` is the quickstart |

## Repository layout

```
context-firewall/
├── src/
│   ├── server/         # MCP tools, request handling
│   ├── policy/         # engine: grants, TTL, discoverability
│   ├── consent/        # pending queue, notifier, CLI prompt
│   ├── store/          # YAML load/validate/save, atomic writes
│   ├── audit/          # JSONL log + ledger sink (agent-event.v0, pinned schema)
│   ├── importers/      # chatgpt-export.ts, claude-memory.ts
│   └── cli.ts          # init | serve | enroll | approve | deny | status | import
├── schemas/            # context.schema.json, policy.schema.json (editor autocomplete!)
├── examples/           # demo profile + scripted restaurant-agent walkthrough
├── docs/               # threat-model.md, format.md (HCP/open-context mapping), clients/
├── tests/
└── community files (see standards below)
```

## Engineering & open-source standards

### License & legal

**Apache-2.0**, `LICENSE` at root, copyright `(c) 2026 Ketrium Labs`. No CLA.

### Community files

Full baseline before first feature commit: `README.md`, `CONTRIBUTING.md` (pnpm setup ≤5 commands), `CODE_OF_CONDUCT.md` (Contributor Covenant v2.1), `SECURITY.md` (Security Advisories; ack ≤72h; **policy-bypass and data-leak bugs are always HIGH** — this repo holds people's personal data paths), `CHANGELOG.md` (Keep a Changelog), issue forms (bug/feature + `client_compat.yml` for per-MCP-client quirks), PR template, `dependabot.yml` (npm + github-actions weekly grouped), `.editorconfig` (2-space TS), `.gitignore` (**`*.yaml` test profiles with real-looking data never committed; fixtures are obviously fake**). Discussions on; squash-merge; branch protection; `good first issue` = importers and client-compat docs.

### README structure

One-liner + demo GIF (restaurant agent gets allergies, refused salary, phone notification for an ungranted ask) → badges → **Quickstart** (`npx context-firewall init` → add 4 lines to the client's MCP config) → why → the two YAML files explained → **threat model: what this does and does NOT protect against** (local malware, client impersonation, no encryption-at-rest yet — each stated plainly) → Stanford HCP + open-context citations → roadmap/contributing/license.

### Versioning & releases

SemVer from `0.1.0`; **policy/config file formats are versioned** (`version: 1` key) with automatic migration on load — breaking a user's policy file silently is the one unforgivable bug. Conventional Commits; **changesets** → GitHub Release → npm publish with `--provenance`; signed tags.

### CI/CD

`ci.yml`: Biome → tsc strict (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) → vitest with coverage (≥85% on `policy/` — the engine is the product) on Node 20/22 × **ubuntu/macos/windows** (notifications + file paths are OS-specific). `codeql.yml` weekly. `pnpm audit` warn pre-1.0. Actions SHA-pinned, minimal permissions; release workflow separate.

## Testing strategy

- **Policy-engine property tests:** deny-by-default holds under arbitrary policy files; expired TTL never grants; `list_available` never leaks a non-discoverable namespace name (test this one hard — it's the subtle leak).
- **Consent-flow tests:** pending → approve/deny → persisted grant; crash between notification and decision leaves a re-promptable pending entry, never an implicit grant.
- **MCP integration test:** real `@modelcontextprotocol/sdk` client in-process driving the server end-to-end: granted read, redacted read, consent round-trip.
- **Importer golden tests:** committed (fake) ChatGPT/Claude export fixtures → expected draft `context.yaml`.
- **Ledger contract test:** emitted events validate against pinned `agent-event.v0.json`.
- **Atomic-write tests** for the YAML store on all 3 OSes.

## Build plan — milestones

**M0 — Scaffold (day 0.5).** Community baseline, CI green, npm name claimed.

**M1 — Formats + store (day 1).** context/policy schemas (zod + published JSON Schema), atomic YAML store, migration scaffold, `docs/format.md` with HCP/open-context mapping. *DoD: schema validation errors are actually helpful; editor autocomplete works via JSON Schema.*

**M2 — MCP server + policy engine (days 2–3).** `get_context`, `list_available`, `request_access`; deny-by-default engine with TTL. *DoD: property tests green; real MCP client integration test passes; request log written.*

**M3 — Consent UX (day 4).** Pending queue, OS notification + CLI approve/deny, once/always/never with TTL. *DoD: full consent round-trip demoed on Windows and macOS with a real client (Claude Code as first-class documented client).*

**M4 — Importers + enroll (day 5).** ChatGPT-export and Claude-memory importers; `enroll` token flow. *DoD: golden tests green; a fresh user reaches a working firewall from a real export in <10 minutes.*

**M5 — Ship kit (day 6).** README + GIF, threat-model doc (reviewed for overclaim), demo mode, `docs/clients/` for the top 3 MCP clients, ledger sink behind env config. *DoD: launch checklist ticked.*

**M6 — Launch (day 7).** `v0.1.0` on npm with provenance. Show HN; **r/LocalLLaMA is the primary channel** (privacy-first audience is exactly there). Cite Stanford HCP in the post; ping the open-context maintainers as allies.

### Launch checklist

- [ ] `npx context-firewall init` verified cold on win/mac/linux
- [ ] Demo GIF embedded; scripted demo runs green
- [ ] Threat-model doc states every limitation plainly (no overclaim — this audience will check)
- [ ] Community files present; importer `good first issue`s seeded
- [ ] Published with npm provenance; signed tag
- [ ] 24h response SLO for week one

## Post-launch

Encryption-at-rest via OS keychain (the tracked v0.2 flagship), more importers (Gemini, local notes), grant expiry notifications, policy dry-run (`what would agent X see?` — great demo command), HTTP transport for remote-but-still-yours setups. Watch HCP standardization and converge when something real lands.

**Maintenance policy:** weekly triage; data-leak reports are HIGH per SECURITY.md; scoped small.

## Synergy with other ketriumlabs projects

Every request/grant/denial can forward to [agent-activity-ledger](../agent-activity-ledger/plan.md) as `agent-event.v0` (`source.integration: "context-firewall"`) — "what did agents ask about me" joins "what did agents do" in one timeline. That combined view is a launch story neither project has alone.

## Sequence position

**Most ambitious build** — do after the earlier projects, once there's standing in the community.
