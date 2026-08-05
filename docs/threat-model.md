# Threat model

This is a **consent and organization tool, not a sandbox.** Read this
before trusting it with anything sensitive — the privacy-conscious
audience this project is for will check, and overclaiming here would be
the one mistake that costs all credibility.

## What context-firewall actually does

1. **Deny-by-default, structurally.** No namespace or field is readable by
   any client without an explicit grant recorded in `policy.yaml`. This
   isn't a default that can be flipped — `policy.yaml`'s schema rejects
   `defaults: allow` outright (see `src/store/policySchema.ts`).
2. **Per-field, revocable grants with real expiry.** "Once" consumes
   itself after one read. TTL grants actually expire (checked against wall
   clock on every request, not cached). "Never" is a remembered refusal,
   not silence.
3. **Every request is logged**, granted or not, locally in
   `log.jsonl` — plain JSON lines, `cat`-able, optionally forwarded to
   agent-activity-ledger.
4. **`list_available` never reveals more than `policy.yaml`'s
   `discoverable` list explicitly names** — existence of a namespace is
   itself information (see design decision #2 in `plan.md`), and this is
   the one behavior tested hardest in this codebase
   (`tests/policy-engine.test.ts`'s `discoverableNamespaces` suite,
   including a property test).

## What it does NOT protect against

**1. Client identity is a token, not a proof of software identity.**
MCP gives no cryptographic guarantee that the process on the other end of
stdio is the client it claims to be. `context-firewall`'s answer: each
enrolled client gets its own bearer token
(`context-firewall enroll <name>`), pasted into that specific client's MCP
config as an environment variable. **Whoever holds that token IS that
client, as far as this tool is concerned** — if another local process
reads the token out of the client's config or environment, it can
impersonate that client completely. This is a real, structural limitation
of building on MCP's current identity model, not a bug to be fixed later.
Treat enrollment tokens the way you'd treat any bearer credential: don't
paste them somewhere a different process can read, and re-enroll (which
invalidates the old token) if you suspect one leaked.

**2. Local malware with filesystem access reads everything.**
`context.yaml` and `policy.yaml` are plaintext YAML on disk, by design —
"the files are the UI," auditable with `cat`, diffable, backupable in a
private git repo. That design choice means anything with read access to
your filesystem (malware, a compromised account, a nosy process running
as you) can read `context.yaml` directly, bypassing the policy engine
entirely. The policy engine mediates MCP tool calls; it cannot mediate raw
filesystem access.

**3. No encryption at rest in v0.1.** Explicitly a v0.2 roadmap item (OS
keychain-wrapped key), not shipped yet. Your OS's own disk encryption
(FileVault, BitLocker, LUKS) is your actual protection today.

**4. A compromised or malicious MCP client can still ask for anything —
it just can't get it without a grant.** `request_access` costs the client
nothing to call; the notification/prompt burden falls on the human. A
client that spams requests could be an irritant. There's no rate-limiting
on `request_access` calls in v0.1.

**5. This doesn't detect or prevent an agent using the data it WAS granted
in ways you didn't intend.** Once a grant permits a read, context-firewall
has no visibility into what the agent does with the value afterward. It's
a gate on disclosure, not a usage-tracking system for data after it leaves
the gate.

## Why plaintext YAML, deliberately

A database or an encrypted blob would hide exactly what's shared and with
whom behind an opaque format only this tool's own CLI could inspect. Two
plain YAML files anyone can `cat`, diff, and back up in a private git repo
is a conscious tradeoff: **auditability over secrecy-by-obscurity**, given
that filesystem access is the boundary that actually matters (see #2
above) and this format doesn't change that boundary either way.

## Reporting a vulnerability

See [SECURITY.md](../SECURITY.md). Policy-bypass and data-leak bugs — a
denied field returned anyway, a non-discoverable namespace name leaking
through `list_available`, an expired grant still honored — are always
HIGH severity.
