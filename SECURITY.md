# Security Policy

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities.

Report privately via [GitHub Security Advisories](../../security/advisories/new)
for this repository.

## Response SLO

- **Acknowledgement:** within 72 hours.
- **Fix or mitigation plan:** within 14 days for HIGH+ severity findings.
- **First release week (v0.1.0):** 24-hour response target.

**Policy-bypass and data-leak bugs are always HIGH severity.** This repo
holds people's personal data paths on disk. Examples that qualify: a
denied/ungranted field returned anyway, `list_available` revealing a
non-discoverable namespace name, an expired TTL grant still honored, a
client able to read another client's grants, or a crash leaving an
implicit grant instead of a re-promptable pending request.

## Supported Versions

Only the latest `0.x` minor release is supported pre-1.0.

## What this tool does NOT protect against

See [`docs/threat-model.md`](docs/threat-model.md) — stated plainly, not
buried. In short: local malware with filesystem access, a client that lies
about its own identity, and (in v0.1) data at rest without OS-level disk
encryption are all out of scope. Reports about these are welcome as
roadmap input, not vulnerabilities in the tool as designed.

## Scope

In scope: `src/policy/`, `src/consent/`, `src/store/`, `src/server/`
(MCP tool handlers), `src/audit/`. Importers (`src/importers/`) producing
an incorrect draft `context.yaml` is a bug, not a security issue — the
user reviews and edits the draft before it's ever served.
