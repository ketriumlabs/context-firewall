# File formats

## `context.yaml`

```yaml
version: 1
identity:
  name: Jane Testperson
  city: Bengaluru
preferences:
  diet: vegetarian
  seat: window
health:
  allergies: [peanuts]
finance:
  salary: 120000   # exists, but nobody gets it by default
```

- `version: 1` — see [versioning](#versioning--migration) below.
- Every other top-level key is a **namespace** — a free-form object of any
  shape. Namespaces nest arbitrarily (`health.allergies` is a dot-path into
  `health: { allergies: [...] }`).
- No required namespaces. `identity`/`preferences`/`health`/`finance` are
  a starting convention (see [taxonomy](#taxonomy--citations) below), not
  a schema requirement — add whatever namespaces fit you.
- JSON Schema for editor autocomplete: [`schemas/context.schema.json`](../schemas/context.schema.json).

## `policy.yaml`

```yaml
version: 1
defaults: deny          # fixed — see docs/threat-model.md
discoverable: [identity, preferences]
clients:
  restaurant-bot:
    tokenHash: "scrypt:1a2b...:9f8e..."
    grants:
      - namespace: preferences
        access: read
        decision: allow
        expires: never
        grantedAt: "2026-08-05T12:00:00.000Z"
      - namespace: health.allergies
        access: read
        decision: allow
        expires: once
        grantedAt: "2026-08-05T12:05:00.000Z"
      - namespace: finance.salary
        access: read
        decision: deny
        expires: never
        grantedAt: "2026-08-05T12:06:00.000Z"
```

- **`defaults: deny`** is fixed at the schema layer — `defaults: allow` is
  rejected outright, not just discouraged. See
  [`docs/threat-model.md`](threat-model.md).
- **`discoverable`** — namespace names `list_available` may reveal to
  agents. A namespace not listed here is invisible to `list_available`
  even if it exists in `context.yaml` and even if a client has a grant for
  a specific field inside it.
- **`clients.<name>.tokenHash`** — scrypt hash of the token minted by
  `context-firewall enroll <name>`. Never the raw token (see
  [threat model](threat-model.md) on what a token does and doesn't prove).
- **Grants** — `namespace` is a dot-path (whole namespace or one field).
  `expires` is `"never"`, `"once"` (consumed after one successful read),
  or an ISO-8601 timestamp (a TTL grant). `decision: "deny"` is a
  **remembered refusal**, not just an absent grant — it's what stops the
  same field being re-asked-about forever after a user says no once.
- JSON Schema: [`schemas/policy.schema.json`](../schemas/policy.schema.json).

## Versioning & migration

Both files carry a `version` integer. Loading a file with a version
*older* than what the running `context-firewall` understands triggers an
automatic migration chain (`src/store/migrate.ts`); a version *newer*
than what's installed raises a clear "upgrade context-firewall" error
instead of misparsing the file. There is exactly one version today, so
the migration chain is empty — but the machinery and its tests
(`tests/store.test.ts`) exist now, deliberately, because "silently break
a user's policy file on an upgrade" is treated as this project's single
worst possible bug.

## Taxonomy & citations

The starter namespace layout (`identity`, `preferences`, `health`,
`finance`) is adapted from two sources rather than invented:

- Stanford Digital Economy Lab's Human Context Protocol work, which
  proposes a similar category split for portable personal context.
- The `open-context` project's field categories for portable AI memory.

Neither is a ratified standard, and this project doesn't claim to
implement either one exactly — `context.yaml`'s namespaces are free-form
on purpose, so you're never blocked by a taxonomy that doesn't fit you. If
a real standard converges from this space, migrating context-firewall to
align with it is the plan (see [`docs/roadmap.md`](roadmap.md)) rather
than competing with it.
