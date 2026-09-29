# AGENTS.md — Skillgap

Repo-level instructions for coding agents. Read this before touching code.
Deeper, task-specific recipes live in `.opencode/skills/` (see the index at the bottom).

## What this is

Skillgap is an Nx + pnpm monorepo for a skill-contest platform:

- `apps/api` — NestJS 11 modular monolith (REST `/api/v1` + Socket.IO), Prisma 7 → PostgreSQL, Redis cache + BullMQ
- `apps/website` — Next.js 16 admin dashboard (App Router, TanStack Query, Zustand, shadcn/ui, Biome)
- `apps/mobile` — Expo / React Native app (Expo Router, NativeWind, TanStack Query)
- `libs/shared/interfaces`, `libs/api/data-access` — shared contracts

Clients never talk to the database. All data flows through the versioned REST API and the Socket.IO gateway.

## Golden rules

1. **Match the app you're in.** The three apps have *different* formatters/linters. There is no repo-wide formatter. Never reformat one app with another's tool.
2. **Never edit `apps/website/src/components/ui/**`.** shadcn/ui primitives are excluded from Biome and must stay generated-verbatim.
3. **Run `prisma generate` before build/lint/typecheck of the API.** The Prisma client is generated into the gitignored `apps/api/src/generated/` and aliased as `@skillgap/prisma`. A stale client breaks types silently.
4. **Money is never `Float` in new code.** New monetary columns are `Decimal` (or integer minor units). See `skillgap-money-settlement`.
5. **Responses use the envelope.** Controllers return raw data; `TransformInterceptor` wraps it as `{ success, message, data }`. Do not hand-build the envelope.
6. **Never commit secrets.** `.env` files are present in several apps — read names from code, never print values, never stage them.
7. **Conventional Commits are enforced** by commitlint (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, `test:`).
8. **The pre-commit hook is a no-op placeholder** (lint is commented out). Lint/typecheck yourself — nothing will catch it for you. CI's lint/test step is also commented out in `.github/workflows/ci.yml`.

## Commands

| Task | Command |
|------|---------|
| Dev (all) | `pnpm dev` |
| Dev API | `pnpm dev:api` (port 3500) |
| Dev website | `pnpm dev:website` (port 3001) |
| Dev mobile | `pnpm dev:mobile` |
| Build API | `pnpm build:api` |
| Build website | `pnpm build:website` |
| Test API | `pnpm test:api` |
| Test website | `pnpm test:website` |
| Lint API | `pnpm lint:api` |
| Lint website | `pnpm lint:website` |
| Lint mobile | `pnpm --filter @skillgap/mobile lint` |
| Prisma generate | `pnpm prisma:generate` |
| Prisma migrate (deploy) | `pnpm prisma:migrate` |
| Prisma migrate (dev, Docker) | `docker compose exec api npx prisma migrate dev` |
| Affected checks | `pnpm affected:lint` / `pnpm affected:test` / `pnpm affected:build` |

Prefer `nx affected:*` over full-repo runs on this large monorepo.

## Where things live

- API feature modules: `apps/api/src/modules/<domain>/` → see `skillgap-api-module`
- API schema/migrations: `apps/api/prisma/` → see `skillgap-db-change`
- Web dashboard section: `apps/website/src/app/(main)/dashboard/<section>/` → see `skillgap-web-feature`
- Mobile screen: `apps/mobile/app/(tabs)/` → see `skillgap-mobile-screen`
- Shared types: `libs/shared/interfaces/src/index.ts`

## Non-negotiables per area

- **API:** thin controllers, business logic in services, DTOs with `class-validator`, Swagger decorators on every route, `@Throttle` on mutating routes, gate with `@Permissions`/`@Roles`.
- **Auth/RBAC:** never add a JWT fallback secret, never leave a route ungated by accident, authorize socket room joins. See `skillgap-auth-rbac`.
- **Money/settlement:** guarded state transitions, idempotency, no side effects inside `$transaction`. See `skillgap-money-settlement`.
- **Web:** `API_ENDPOINTS` + `queryKeys` registries only — no hardcoded URLs or literal query-key arrays.
- **Mobile:** use the central `services/api.ts` class and `sessionStore`; do not copy the misspelled `utitlity/` directory name.

## Skill index

| Skill | Use when |
|-------|----------|
| `skillgap-api-module` | Adding/changing a NestJS feature module |
| `skillgap-db-change` | Editing `schema.prisma`, adding migrations/indexes |
| `skillgap-quality-gate` | Deciding "is this done?" before commit/PR |
| `skillgap-money-settlement` | Touching balances, payments, escrow, payouts, votes |
| `skillgap-auth-rbac` | Auth, guards, permissions, sockets, tokens |
| `skillgap-web-feature` | Adding a dashboard resource to Next.js |
| `skillgap-mobile-screen` | Adding a screen/service to the Expo app |

## Workflow

Planning artifacts live in `.planning/` (PROJECT.md, REQUIREMENTS.md, ROADMAP.md, `codebase/` map). Check `.planning/codebase/` for deep reference before large changes.
