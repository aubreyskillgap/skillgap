# Skillgap

## What This Is

Skillgap is a **live, deployed skill-contest platform** where users enter contests (often with a stake) and winners are paid out. It is an Nx + pnpm monorepo containing a NestJS 11 REST/Socket.IO API, a Next.js 16 admin dashboard, and an Expo / React Native mobile app, all sharing one versioned `/api/v1` API. Production runs on a VPS via Docker Compose at `skillgap.co` (web), `api.skillgap.co` (API), and `chat.skillgap.co` (Chatwoot).

This project is **brownfield and in production**. The work here is incremental updates and defect fixes — not a rebuild.

## Core Value

**Contest outcomes and money movement are correct and trustworthy.** Participants must be paid exactly once and correctly; the platform must never lose, double-count, or leak funds or private data. Every change must preserve the working product.

## Business Context

- **Customer**: Contest participants (players) and platform operators (admins/referees).
- **Revenue model**: Platform commission on contest stakes; payments processed via Paystack (NGN).
- **Success metric**: Contests settled correctly with no financial discrepancies and no production regressions. *(Confirm the specific target metric.)*
- **Strategy notes**: None linked yet.

## Requirements

### Validated

<!-- Shipped and confirmed valuable — inferred from the existing codebase (see .planning/codebase/). -->

- ✓ Custom JWT auth — register/login/refresh, argon2 hashing, persisted `UserSession` rows, RBAC roles & permissions — existing
- ✓ Contest lifecycle & voting — contests module with vote-driven payout — existing
- ✓ Payments via Paystack — deposits, withdrawals, transfers, recipients, webhook — existing
- ✓ Dispute handling — disputes module + socket namespace — existing
- ✓ Admin dashboard — Next.js App Router, TanStack Query, permission-gated sections — existing
- ✓ Mobile app — Expo: auth, contests, wallet (deposit/withdraw), notifications — existing
- ✓ Media uploads — Cloudinary (profile, background, contest images) — existing
- ✓ Notifications — transactional email (SMTP + BullMQ queue) and Expo push — existing
- ✓ Realtime — Socket.IO gateway (namespaces `contests`, `notifications`, `disputes`) with Redis adapter — existing
- ✓ Deployment pipeline — Docker images built in GitHub Actions, deployed to VPS via `scripts/deploy.sh` (staging + prod) — existing

### Active

<!-- Current scope. Building toward these. -->

**Fixes & hardening (known defects — see `.planning/codebase/CONCERNS.md`)**

- [ ] Fix `performPayout` to use the `client` transaction parameter, not the `tx` closure — admin/manual settlement currently crashes
- [ ] Make deposit verification idempotent (guard + unique `Transaction.reference`) — prevents double-credit
- [ ] Handle duplicate-vote race — catch Prisma `P2002` and return `ConflictException`
- [ ] Guard contest settlement atomically so concurrent settlements cannot both pay out
- [ ] Restore access control on `GET /dashboard/summary`
- [ ] Remove JWT fallback secrets and fail fast at bootstrap when secrets are unset
- [ ] Authorize WebSocket room joins (`contest:<id>`, `dispute:<id>`)
- [ ] Scope payments endpoints to the caller; permission-gate gateway-admin operations
- [ ] Remove sensitive Paystack payload logging; decide the admin PIN verification path
- [ ] Re-enable the disabled CI lint/test gate

**Product updates (deployed app)**

- [ ] Updates to the deployed app — **scope to be specified by the user**

### Out of Scope

- Microservices / re-architecture of the modular monolith — the current design works and a rewrite is high-risk
- Breaking `/api/v1` contract changes — web and mobile clients are in the wild; responses stay backward compatible
- Big-bang migration of all existing `Float` money columns to `Decimal` — deferred to a dedicated, backed-up migration phase; **new** money columns use `Decimal` only
- Wholesale rewrite of god services — refactor only incrementally where a change requires it
- New auth provider (Azure AD B2C) — `apps/mobile/config.ts` is dead config; custom JWT remains

## Context

- Monorepo: `apps/api` (NestJS, ESLint+Prettier), `apps/website` (Next.js, Biome), `apps/mobile` (Expo, expo lint); shared contracts in `libs/`.
- Deep reference lives in `.planning/codebase/` (STACK, ARCHITECTURE, STRUCTURE, CONVENTIONS, TESTING, INTEGRATIONS, CONCERNS).
- Money is currently stored as `Float` and settlement has known race/idempotency defects — the highest-risk area. See skill `skillgap-money-settlement`.
- Security controls are partially disabled: admin PIN verification, dashboard permission decorator, and the CI lint/test step are all commented out. See skill `skillgap-auth-rbac`.
- Test coverage is effectively absent (no committed Jest config; only scaffold specs), and there is **no observability/error tracking**. Verification is manual.
- API is necessary for all data; clients never touch the database. `.env` files exist locally — never commit them.

## Constraints

- **Compatibility**: `/api/v1` is consumed by a deployed web app and shipped mobile builds. No breaking request/response changes; additive fields only where needed.
- **Data**: Production PostgreSQL holds live financial data. Migrations must be additive (expand-contract); no destructive drops or type changes without a backfill and a backup.
- **Deployment**: Changes ship via Docker images built in CI and deployed through `scripts/deploy.sh` to staging then prod.
- **Quality gates**: Pre-commit lint is a no-op and CI lint/test is disabled — every change is verified manually per `skillgap-quality-gate`.
- **Secrets**: Never commit or log secrets; tokens/tokens storage already has known weaknesses to avoid worsening.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Keep the single modular monolith | Working, deployed product; rewrite risk too high | — Pending |
| Additive-only schema changes | Live financial data must not be broken | — Pending |
| Fix known money/security defects as part of this milestone | Correctness and safety outrank new features | — Pending |
| New money columns use `Decimal`; existing `Float` deferred | Avoid a risky live-data conversion now | — Pending |
| Match per-app tooling; no repo-wide formatter | The three apps intentionally differ | — Pending |
| Introduce agent skills for uniform work | Encode conventions + defect guardrails once | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Business Context check — customer, revenue model, success metric still accurate?
4. Audit Out of Scope — reasons still valid?
5. Update Context with current state

---
*Last updated: 2026-09-29 after initialization (seeded from `.planning/codebase/` map + CONCERNS)*
