# Contributing to context-firewall

## Dev setup (5 commands)

```bash
git clone https://github.com/ketriumlabs/context-firewall.git
cd context-firewall
corepack enable
pnpm install
pnpm test
```

## Before you open a PR

- `pnpm lint` (Biome) — `pnpm lint:fix` to auto-fix
- `pnpm typecheck` (strict `tsc --noEmit`)
- `pnpm test` — `src/policy/` should stay above 85% coverage (it's the
  product's actual trust boundary)
- Add a [changeset](https://github.com/changesets/changesets) if this is a
  user-visible change: `pnpm changeset`

## Test fixtures must be obviously fake

Never commit anything that looks like real personal data, even as a test
fixture. `fixtures/` and `examples/` use deliberately fake names (see
existing fixtures for the pattern) — "Jane Testperson", `test@example.com`,
made-up allergies. `.gitignore` also blocks `.context-firewall/` and
`*.context.yaml`/`*.policy.yaml` outside `tests/` and `examples/` as a
second line of defense.

## Policy/consent changes get extra scrutiny

This repo holds people's personal data paths. Anything touching
`src/policy/` or `src/consent/` needs:
1. A test proving deny-by-default still holds for the new code path.
2. If it touches `list_available`: a test proving a non-discoverable
   namespace name is never leaked, even indirectly (error messages, timing
   differences documented as out of scope, etc.).

See [SECURITY.md](SECURITY.md) — policy-bypass and data-leak bugs are
always HIGH severity.

## Good first issues

New importers (`src/importers/`) and per-client compatibility docs
(`docs/clients/`) are seeded as `good first issue`.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/). PRs are squash-merged.
