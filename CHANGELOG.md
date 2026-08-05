# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Policy/config file formats are versioned independently (a `version:` key
in `context.yaml`/`policy.yaml`) with migration on load — see
[`docs/format.md`](docs/format.md). Breaking a user's existing policy file
silently is treated as the one unforgivable bug in this project.

## [Unreleased]

### Added
- Initial scaffold: `context.yaml`/`policy.yaml` schemas (zod + published
  JSON Schema) with migration-on-load, atomic YAML store, a deny-by-default
  policy engine (TTL grants, discoverability), an MCP server exposing
  `get_context`/`list_available`/`request_access`, a file-based consent
  queue with OS-notification + CLI approve/deny, a local JSONL audit log
  with an optional agent-activity-ledger sink, ChatGPT/Claude-memory
  importers, and the `context-firewall` CLI.
