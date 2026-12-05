-- Phase 8 / plan 08-01 — provision the `view dashboard` permission (SEC-03, D-09).
--
-- Data-only, additive, and re-runnable. These are three idempotent INSERTs;
-- there is no DDL here — no table, column, role, permission, or existing grant
-- is altered, dropped, or renamed. Re-executing this file changes no row count.
--
-- Ordering (backfill, not fresh-install). Inserts 2 (`role_permissions`) and 3
-- (`user_permissions`) SELECT FROM `roles`/`user_roles`; on a FRESH database
-- `prisma migrate deploy` runs BEFORE `seed.ts` creates the predefined roles,
-- so those inserts match zero rows and are a BACKFILL for `roles` rows that
-- already exist at deploy time. A fresh install relies on `seed.ts` for the
-- role links: its `predefinedPermissions` loop upserts the permission and links
-- it to `super admin`/`admin` (seed.ts:114-165). Only insert 1 (the permission
-- row) applies unconditionally on a fresh DB; scripts/deploy.sh brings the API
-- container up (step 3) before running migrate/seed (steps 5-6), so the grants
-- must not be assumed to pre-exist the running API.
--
-- The third insert is an INTENTIONAL, ACCEPTED extension of D-09/RESEARCH A2
-- (review finding 5): the website reads DIRECT `user_permissions` only from
-- GET /users/me, so role-only provisioning would leave the sidebar nav gate
-- (D-12, plan 08-02) disagreeing with the API gate. Granting `view dashboard`
-- directly to every `admin`-role user is a chosen least-privilege trade-off so
-- both surfaces agree — not an accidental over-grant. It is scoped to
-- `roles.name = 'admin'` only; the `user` role is never granted this
-- permission. Cross-reference: 08-RESEARCH.md A2 and threat T-8-09 (accepted).

-- 1. The permission itself. `permissions.id` is TEXT with a Prisma `uuid()`
--    default, so hand-written SQL supplies `gen_random_uuid()::text`.
INSERT INTO "permissions" ("id","name") VALUES (gen_random_uuid()::text, 'view dashboard')
ON CONFLICT ("name") DO NOTHING;

-- 2. Role grants: `admin` and `super admin` only. Composite PK, so the bare
--    ON CONFLICT DO NOTHING needs no conflict target.
INSERT INTO "role_permissions" ("roleId","permissionId")
SELECT r."id", p."id"
FROM "roles" r, "permissions" p
WHERE r."name" IN ('super admin','admin') AND p."name" = 'view dashboard'
ON CONFLICT DO NOTHING;

-- 3. Direct grants for existing admin-role users (D-12 sidebar parity; accepted
--    trade-off above). Zero rows is a valid outcome when no admin users exist.
INSERT INTO "user_permissions" ("userId","permissionId")
SELECT ur."userId", p."id"
FROM "user_roles" ur
JOIN "roles" r ON r."id" = ur."roleId"
CROSS JOIN "permissions" p
WHERE r."name" = 'admin' AND p."name" = 'view dashboard'
ON CONFLICT DO NOTHING;
