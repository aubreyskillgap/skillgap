---
name: skillgap-db-change
description: Use when editing apps/api/prisma/schema.prisma, adding a Prisma migration, adding indexes or unique constraints, or changing data types (including money) for the Skillgap project. Covers the generate-before-build requirement, the migration workflow, and the Decimal-for-money rule.
---

# Skillgap — Prisma schema & migration recipe

Database is PostgreSQL, accessed via Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`).

## Key files

- Schema: `apps/api/prisma/schema.prisma`
- Migrations: `apps/api/prisma/migrations/`
- Prisma config: `apps/api/prisma.config.ts` (loads env via `dotenv`)
- Generated client: `apps/api/src/generated/client/` — **gitignored**, ~38 MB, aliased `@skillgap/prisma`
- Service wrapper: `apps/api/src/prisma/prisma.service.ts`

## The generate-before-build rule

The generated client is not committed. Any build, lint, or typecheck of the API that references Prisma types will use a **stale or missing** client unless you regenerate first.

```bash
pnpm prisma:generate          # nx prisma:generate @skillgap/api
```

If you edited `schema.prisma` and types look wrong in the editor, this is almost always why. `Dockerfile.api` and CI must run generate before build — verify when touching build config.

## Migration workflow

Local dev (Prisma runs inside the Docker API container):

```bash
docker compose exec api npx prisma migrate dev --name <snake_case_description>
```

Apply already-authored migrations (never hand-edit applied SQL):

```bash
pnpm prisma:migrate           # nx prisma:dev:deploy @skillgap/api
```

Rules:
- One logical change per migration; descriptive snake_case names.
- Never edit a migration that has been applied anywhere. Add a new one.
- Migration names and SQL are code — review them before committing.
- Column renames/drops on populated tables need an explicit backfill/expand-contract plan.

## Data-type rules

**Money must not be `Float`.** Existing monetary columns are `Float` (e.g. `User.balance`, `Contest.stake`/`escrowTotal`, `Transaction.amount`) and that is a known defect — do not extend it.

- New monetary columns: `Decimal @db.Decimal(p, s)` (e.g. `@db.Decimal(14, 2)`) or integer minor units (`Int` cents).
- Format at API edges via `apps/api/src/common/utils/currency.ts`.
- Converting existing `Float` → `Decimal` requires a coordinated data migration and is a dedicated phase, not a drive-by change.

Other conventions:
- Timestamps: `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`.
- Soft deletes use `deletedAt DateTime?` and queries filter `deletedAt: null`.
- Enums are Prisma enums, re-exported to code from `@skillgap/prisma`.

## Indexes and constraints (apply deliberately)

Hot paths currently lack indexes. When a query filters/joins on a column, add the index in the same change:

- `Transaction.paymentReference` — add `@unique` (dedicated deposit/withdrawal idempotency key). Do **not** unique `Transaction.reference`: it intentionally holds duplicate `settle_*`/`escrow_*` values for settlement/escrow history. `Transaction.status` needs an index.
- `Contest.hostId`, `Contest.opponentId`, `Contest.state` — index.
- `UserSession.userId` — index.
- Uniqueness that enforces a business rule belongs in the DB, not only in service code (e.g. `@@unique([contestId, voterId])` already exists for votes).

## Changing the schema safely

1. Edit `schema.prisma`.
2. `docker compose exec api npx prisma migrate dev --name ...`
3. `pnpm prisma:generate`
4. Update the service code that uses the changed model (types come from the generated client).
5. `pnpm lint:api` and build.
6. Commit `schema.prisma` **and** the new migration folder together.

## Checklist

- [ ] Schema edit is minimal and intentional
- [ ] New monetary columns are `Decimal`/integer, not `Float`
- [ ] Indexes/unique constraints added for new query paths
- [ ] Migration generated with a descriptive name
- [ ] `pnpm prisma:generate` ran after the schema change
- [ ] Dependent services updated; `pnpm lint:api` + build pass
- [ ] `schema.prisma` and migration committed together
