---
name: skillgap-quality-gate
description: Use when deciding whether a change is "done" before committing or opening a PR in Skillgap — running the correct per-app lint/format/typecheck/build commands, regenerating Prisma, and writing a Conventional Commit. Covers the fact that the pre-commit hook and CI lint/test steps are disabled.
---

# Skillgap — quality gate (definition of done)

**Critical context:** the Husky pre-commit hook is a placeholder (lint commented out) and the CI lint/test step is commented out in `.github/workflows/ci.yml`. **Nothing checks your work automatically.** You must run these yourself.

## Pick the right tool per app — there is no repo-wide formatter

| App | Formatter/Linter | Command |
|-----|------------------|---------|
| `apps/api` | ESLint + Prettier | `pnpm lint:api` (`nx lint @skillgap/api`) |
| `apps/website` | Biome 2.3.8 | `pnpm lint:website` (`nx lint @skillgap/web`) or `pnpm --filter @skillgap/web check` |
| `apps/mobile` | eslint-config-expo | `pnpm --filter @skillgap/mobile lint` |

Never run one app's formatter over another app. API = `singleQuote`/`trailingComma: all`; Website = double quotes, semicolons, 120 cols; Mobile = expo preset. `apps/website/src/components/ui/**` is excluded from Biome — do not reformat it.

## The gate

Run only what applies to what you changed (use `nx affected` on the monorepo):

```bash
# 0. If you touched apps/api/prisma/schema.prisma or see stale Prisma types:
pnpm prisma:generate

# 1. Lint (affected is fastest on this large repo)
pnpm affected:lint
# or all: pnpm lint:api ; pnpm lint:website ; pnpm --filter @skillgap/mobile lint

# 2. Typecheck / build
pnpm build:api          # nest build — also the API typecheck
pnpm build:website      # next build
# web-only typecheck is covered by next build / biome check

# 3. Tests (only where a suite exists — see skillgap-testing gaps)
pnpm test:api
pnpm test:website
```

`nx affected:build` / `affected:test` is preferred over full-repo runs.

## Before you say "done"

- [ ] Correct app's linter passes, and you did **not** reformat a different app
- [ ] API build/typecheck passes; `prisma generate` ran if the schema changed
- [ ] Web build passes; no edits under `src/components/ui`
- [ ] No hardcoded URLs / literal query-key arrays on the web (`API_ENDPOINTS`, `queryKeys` only)
- [ ] No `console.log` debug/emoji output added; no secrets logged; no `.env` staged
- [ ] No new `Float` money columns; no side effects added inside `$transaction`
- [ ] New API routes are gated (`@Permissions`/`@Roles`) and throttled
- [ ] Tests added for new logic where the domain has a suite (see `skillgap-testing`)

## Commit

Conventional Commits are enforced by commitlint via `.husky/commit-msg`:

```
feat(api): add category archiving
fix(web): correct dashboard permission gate
chore(db): add transaction reference index
refactor(mobile): use central api client
docs: update AGENTS.md
```

Types: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`. Keep the scope as the app/area.

- Never commit `.env` files or generated Prisma client output.
- `schema.prisma` + its migration folder go in the same commit.
- Do not amend a commit that has already been pushed; add a new one.

## Known gate gaps (do not rely on them)

- Pre-commit does not lint.
- CI does not run lint or tests; it builds images only.
- No committed Jest config exists at repo root / app level yet.
- Website has `lint-staged` (`biome check --write`) but nothing invokes it via a working hook.

If your change would benefit from these being fixed, treat it as a requirement/phase — not a silent workaround.
