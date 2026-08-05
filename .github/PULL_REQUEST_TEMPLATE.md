## What this does

<!-- one or two sentences -->

## Checklist

- [ ] Tests added/updated
- [ ] `pnpm lint` passes (Biome)
- [ ] `pnpm typecheck` passes
- [ ] Changeset added if this is user-visible (`pnpm changeset`)
- [ ] No real-looking personal data in any fixture (see CONTRIBUTING.md)
- [ ] If this touches `src/policy/` or `src/consent/`: a test proves
      deny-by-default still holds, and (if `list_available` is involved)
      that non-discoverable namespaces are never leaked
- [ ] If this changes `context.yaml`/`policy.yaml`'s schema: the
      `version` key is bumped and a migration is added
