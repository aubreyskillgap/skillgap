# Codebase Concerns

**Analysis Date:** 2026-09-29

## Tech Debt

**God services with mixed responsibilities:**
- Issue: Several NestJS services mix validation, business logic, persistence, notifications, and email orchestration in single files.
  - `apps/api/src/modules/contests/contests.service.ts` (1566 lines)
  - `apps/api/src/modules/dashboard/dashboard.service.ts` (915 lines)
  - `apps/api/src/modules/payments/payments.service.ts` (617 lines)
  - `apps/api/src/modules/categories/categories.service.ts` (509 lines)
  - `apps/api/src/modules/disputes/disputes.service.ts` (463 lines)
  - `apps/api/src/modules/users/users.service.ts` (426 lines)
- Impact: Hard to test, high blast radius for changes, repeated `any`-typed helper code, review difficulty.
- Fix approach: Extract payment-gateway client, settlement/escrow engine, and notification dispatch into dedicated injectable services. Move `executePayout`/`evaluateVotes` logic out of `contests.service.ts` behind a `SettlementService`.

**Pervasive `any` typing and no TypeScript strictness:**
- Issue: `tsconfig.base.json` sets only `skipLibCheck`/`skipDefaultLibCheck`; it does not enable `strict`, `strictNullChecks`, or `noImplicitAny`. `any` appears throughout request objects, DTOs, and transaction callbacks (e.g. `@Req() req: any` in `apps/api/src/modules/users/users.controller.ts`, `apps/api/src/modules/dashboard/dashboard.controller.ts`, `apps/api/src/modules/blocks/blocks.controller.ts`; `async executePayout(..., tx?: any)` in `apps/api/src/modules/contests/services/voting.service.ts`).
- Impact: Type errors do not surface at compile time; exactly the class of bug behind the `tx`/`client` payout defect below.
- Fix approach: Enable `"strict": true` incrementally, replace `@Req() req: any` with a typed `AuthenticatedRequest`, and type Prisma transaction clients as `Prisma.TransactionClient`.

**Duplicated / legacy authentication stack:**
- Issue: `apps/mobile/config.ts` still defines an Azure B2C ROPC `AUTHORITY_URL`, `CLIENT_ID`, and `SCOPE`, while the actual auth flow uses custom JWT via `apps/mobile/services/authSession.ts` and `apps/mobile/services/api.ts` (`EXPO_PUBLIC_BASE_API_URL`). The two base URLs in `config.ts` and `api.ts` disagree.
- Impact: Confusing onboarding, dead configuration, risk of wiring the wrong auth provider.
- Fix approach: Remove `apps/mobile/config.ts` (or reduce to documented runtime config) and keep a single API base URL source.

**Leftover debug logging and commented-out logic:**
- Issue: `apps/api/src/modules/payments/payments.service.ts` lines 159, 282, 299, 636, 690 emit `console.log` of raw Paystack responses. Admin PIN verification is commented out in `apps/api/src/modules/auth/auth.service.ts` (lines 225–235). Dashboard permission is commented out in `apps/api/src/modules/dashboard/dashboard.controller.ts` (line 11). CI lint/test step is commented out in `.github/workflows/ci.yml`.
- Impact: Sensitive payloads in logs; silently disabled security controls; no automated quality gate.
- Fix approach: Remove debug logs or route through `Logger` with redaction; reinstate or delete the PIN/permission code deliberately; re-enable CI `lint test build`.

**Unused shared libraries / alias coupling:**
- Issue: `libs/api/data-access/src/index.ts` and `libs/shared/interfaces/src/index.ts` are essentially empty barrels, while the Prisma client is generated into the ignored, 38 MB `apps/api/src/generated/` directory and aliased as `@skillgap/prisma` (`apps/api/tsconfig.json`).
- Impact: Shared code lives inside the API app; builds require `prisma generate` before compiling, and the alias resolves outside `rootDir`.
- Fix approach: Publish the generated client as a proper workspace package, or keep it out of `src` and import from `node_modules/.prisma`/`@prisma/client`.

**Filesystem hygiene:**
- Issue: Misspelled directory `apps/mobile/utitlity/` (holds `currency.ts`, `image.ts`, `string.ts`); backup file `apps/mobile/metro.config.js.bak`; no `.env.example` at repo root or in `apps/api`.
- Impact: Import paths encode the typo; backup file confuses tooling; no documented required env vars.
- Fix approach: Rename `utitlity` → `utility` with repo-wide import update, delete `.bak`, add `.env.example` enumerating required keys (names only).

## Known Bugs

**Payout crashes when called without an existing transaction:**
- Symptoms: Manual/referee settlement fails at runtime; `TypeError: Cannot read properties of undefined (reading 'user')`.
- Files: `apps/api/src/modules/contests/contests.service.ts` lines 1300–1412.
- Trigger: `performPayout = async (client) => {...}` uses the outer closure variable `tx` (e.g. lines 1307, 1315, 1331, 1382, 1390) instead of the `client` parameter. When called via `settleContest` (line 1273) with no `tx`, the invocation `this.prisma.$transaction(performPayout, ...)` (line 1415) passes a client as `client` but `tx` remains `undefined`.
- Workaround: Only works when called from `VotingService` code paths that pass an existing `tx`; direct administrative settlement is broken.
- Fix approach: Replace every `tx.` reference inside `performPayout` with `client.`.

**Deposit verification can double-credit balance:**
- Symptoms: A repeat/concurrent `GET /payments/verify/:reference` on a successful Paystack reference can credit the account more than once.
- Files: `apps/api/src/modules/payments/payments.service.ts` lines 83–139; `apps/api/prisma/schema.prisma` `Transaction.reference` is nullable, non-unique, and unindexed (line 321).
- Trigger: `findFirst({ where: { reference, status: 'pending' } })` is not atomic and there is no unique constraint on `reference`; two requests can both read `pending`, then both increment `user.balance`.
- Workaround: None.
- Fix approach: Add `@@unique([reference])` (or a dedicated idempotency table), perform a conditional `updateMany({ where: { reference, status: 'pending' }, data: { status: 'success' } })` and only credit when the update count is 1, inside a single transaction.

**Duplicate-vote race surfaces as HTTP 500:**
- Symptoms: Two rapid votes from the same voter throw a raw Prisma `P2002` instead of a handled conflict.
- Files: `apps/api/src/modules/contests/services/voting.service.ts` lines 56–67.
- Trigger: Duplicate check reads `contest.votes` fetched before the transaction (line 26), so concurrent requests both pass the check; the DB `@@unique([contestId, voterId])` then rejects one.
- Workaround: None.
- Fix approach: Catch `P2002` in `castVote` and rethrow `ConflictException`, or use `createMany` with `skipDuplicates` semantics and inspect the result.

**Reflected amount in public payment-success page:**
- Symptoms: `GET /payments/success?amount=...` returns interpolated HTML.
- Files: `apps/api/src/modules/payments/payments.controller.ts` lines 100–114.
- Trigger: `amount` is passed through `parseFloat(...).toFixed(2)`, which neutralizes script injection but still renders untrusted values and a hardcoded `myapp://` redirect; malformed input yields `NaN`.
- Fix approach: Validate `amount` against the stored transaction rather than the query string, and return a static HTML shell/redirect.

## Security Considerations

**Hardcoded JWT fallback secrets:**
- Risk: Access and refresh tokens can be forged if the env vars are absent.
- Files: `apps/api/src/modules/auth/auth.service.ts` lines 396, 404 (`|| 'at-secret'`, `|| 'rt-secret'`); `apps/api/src/modules/auth/strategies/jwt.strategy.ts` line 12; `apps/api/src/modules/auth/strategies/refresh.strategy.ts` line 16; WS verification in `apps/api/src/modules/events/events.gateway.ts` lines 72, 89.
- Current mitigation: Production likely sets `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, but nothing fails fast when they are missing.
- Recommendations: Remove fallbacks and throw at bootstrap if secrets are unset; fail-closed.

**Weak encryption key derivation for stored gateway credentials:**
- Risk: Paystack/Cloudinary secrets are encrypted with a key derived from `DATABASE_URL` (or a static fallback string), using AES-256-CBC without authentication.
- Files: `apps/api/src/modules/system-settings/system-settings.service.ts` lines 17–46.
- Current mitigation: Ciphertext concatenated with IV (`iv:payload`).
- Recommendations: Use a dedicated `SETTINGS_ENCRYPTION_KEY` from the secret store, switch to AES-256-GCM (authenticated), and support key rotation. A DB dump currently yields enough to derive the key.

**Permissive CORS with credentials:**
- Risk: `origin: true` reflects any requesting origin while `credentials: true` is set for HTTP and WebSocket transports.
- Files: `apps/api/src/main.ts` lines 14–17; `apps/api/src/modules/events/events.gateway.ts` line 21.
- Recommendations: Restrict to an explicit allow-list from config.

**Token storage in web client is XSS-exposed:**
- Risk: Access and refresh JWTs are written to both `localStorage` and a JS-set, non-`HttpOnly` cookie.
- Files: `apps/website/src/lib/auth/token-storage.ts` lines 55–71; consumed in `apps/website/src/lib/api/client.ts`.
- Recommendations: Prefer `HttpOnly`, `Secure`, `SameSite` cookies issued by the API, or keep access tokens in memory only.

**Mobile refresh tokens stored unencrypted:**
- Risk: `AsyncStorage` is plaintext on device; refresh token gives 7-day persistence if the device is compromised.
- Files: `apps/mobile/services/sessionStore.ts` lines 1, 53–61.
- Recommendations: Use `expo-secure-store` for token persistence.

**Broken access control on admin dashboard summary:**
- Risk: `GET /api/v1/dashboard/summary` has its `@Permissions('view dashboard')` decorator commented out, so any authenticated principal (including a mobile `user` role) can read platform-wide finance and player metrics.
- Files: `apps/api/src/modules/dashboard/dashboard.controller.ts` lines 10–19.
- Recommendations: Re-apply a permission/role guard and add an integration test asserting 403 for non-admins.

**Payments endpoints lack ownership/role scoping:**
- Risk: `GET /payments/recipient` returns every Paystack transfer recipient globally (`apps/api/src/modules/payments/payments.service.ts` lines 167–180), and `finalize-withdrawal`/`withdraw/verify/:reference` require only a valid JWT with no ownership check on the transfer (`apps/api/src/modules/payments/payments.controller.ts` lines 45–53).
- Files: `apps/api/src/modules/payments/payments.controller.ts`, `apps/api/src/modules/payments/payments.service.ts`.
- Recommendations: Scope recipient listings to the caller, verify `transaction.senderId === req.user.sub` before finalize/verify, and gate gateway-admin operations behind a permission guard.

**WebSocket room joins are not authorized:**
- Risk: Any authenticated socket can join any `contest:<id>` or `dispute:<id>` room and receive private chat/presence traffic.
- Files: `apps/api/src/modules/events/events.gateway.ts` lines 132–144 (comment on line 136 explicitly notes validation is missing).
- Recommendations: Validate that the socket's user is a participant/referee/host of the referenced contest or dispute before joining.

**Uploads trust client-supplied MIME type:**
- Risk: `FileValidationPipe` checks `file.mimetype` (client-controlled) and `MediaService` uploads with Cloudinary `resource_type: 'auto'`, enabling disguised/malicious files.
- Files: `apps/api/src/common/pipes/file-validation.pipe.ts` lines 26–30; `apps/api/src/modules/media/media.service.ts` lines 45–56.
- Recommendations: Sniff file signatures (magic bytes), allow-list extensions, and use `resource_type: 'image'`.

**Password-reset OTPs are in-process, unthrottled, and enumeration-friendly:**
- Risk: OTP state lives in a module-level `Map`, so it breaks under multiple API replicas and is lost on restart; there is no attempt limit, and `sendOtp` returns 404 for unknown emails (user enumeration).
- Files: `apps/api/src/modules/auth/password-recovery/password-recovery.service.ts` lines 12, 19–47.
- Current mitigation: 10-minute expiry, 6-digit `randomInt`.
- Recommendations: Persist OTPs in Redis with a bounded attempt counter, use constant-time comparison, always return a generic response, and invalidate all `UserSession` rows on successful reset (currently not done).

**Sensitive financial data written to logs:**
- Risk: Raw Paystack recipient/transfer/balance payloads and account details are logged via `console.log`.
- Files: `apps/api/src/modules/payments/payments.service.ts` lines 159, 282, 299, 636, 690.
- Recommendations: Delete debug logs; log only reference IDs through the Nest `Logger`.

## Performance Bottlenecks

**In-memory dashboard aggregation:**
- Problem: `dashboard.service.ts` loads earnings/reward transactions (`findMany`) and groups/sums them in JS via `groupByDate` (lines 200–225), plus merges transactions in memory (lines 455–490).
- Files: `apps/api/src/modules/dashboard/dashboard.service.ts`.
- Cause: No database-side aggregation with date bounds/limits for the series.
- Improvement path: Push series aggregation into SQL `groupBy`/raw aggregation with date filters; cap result windows.

**O(sessions) argon verification on refresh:**
- Problem: `refreshTokens` iterates every session for the user and runs `argon.verify` on each (lines 283–298); `listSessions` loads all rows then paginates in memory (lines 359–367).
- Files: `apps/api/src/modules/auth/auth.service.ts`.
- Cause: Refresh token is stored only as a hash, so lookup requires scanning.
- Improvement path: Store a hashed selector/lookup key (or SHA-256 for lookup + argon for verification) and index `UserSession.userId`; paginate at the DB layer.

**Email and notifications sent inside DB transactions:**
- Problem: `voting.service.ts` writes notifications and queues mail inside `prisma.$transaction` (lines 237–291 inside `evaluateVotes`, invoked within the vote transaction at line 91), and payout notification loops run per participant.
- Files: `apps/api/src/modules/contests/services/voting.service.ts`; `apps/api/src/modules/contests/contests.service.ts` (lines 1357–1378).
- Cause: Side effects coupled to transaction scope with 15s timeouts.
- Improvement path: Commit first, then dispatch notifications/email via the queue; use `queueMail` consistently (already async) and batch.

**External gateway calls without timeouts:**
- Problem: `fetch` calls to Paystack (`initialize`, `verify`, `transfer`, `balance`, `resolve`) have no `AbortController`/timeout.
- Files: `apps/api/src/modules/payments/payments.service.ts` (numerous `fetch` calls).
- Improvement path: Wrap calls with a timeout and retry/backoff; consider a typed Paystack client.

**Missing indexes on hot query paths:**
- Problem: `Transaction.reference` and `Transaction.status` are unindexed while webhook/verification queries filter on them (`payments.service.ts` lines 104, 537, 574, 641); `Contest` has no index on `hostId`, `opponentId`, or `state`; `UserSession.userId` is unindexed.
- Files: `apps/api/prisma/schema.prisma` (Transaction lines 313–329, UserSession lines 226–234).
- Improvement path: Add indexes/unique constraints and migrate.

## Fragile Areas

**Escrow/settlement engine:**
- Files: `apps/api/src/modules/contests/contests.service.ts`, `apps/api/src/modules/contests/services/voting.service.ts`.
- Why fragile: Money movement uses read-then-write flows without row locks or idempotency; `settleContest` checks `settled` outside the payout transaction (lines 1259–1273), so two concurrent settlements can both enter `executePayout`. Votes settle payouts inside the voting transaction, and the `tx`/`client` defect above amplifies risk.
- Safe modification: Introduce a guarded transition (`updateMany({ where: { id, settled: false }, data: { settled: true } })` check) and verify the update count before crediting; add explicit regression tests around concurrent settlement.
- Test coverage: None.

**Money stored as floating point:**
- Files: `apps/api/prisma/schema.prisma` lines 19 (`balance Float`), 252–253 (`stake`, `escrowTotal`), 285, 317, 343, 401, 412, 517–534.
- Why fragile: Binary floating point causes rounding drift and unsafe `balance < amount` comparisons across balances, commissions, and team payouts (`winnerPayout / participants.length`).
- Safe modification: Migrate monetary columns to `Decimal`/integer minor units with a coordinated data migration; format at the edge via `apps/api/src/common/utils/currency.ts`.
- Test coverage: None.

**Prisma client generation coupling:**
- Files: `apps/api/tsconfig.json` (`@skillgap/prisma` → `src/generated/client`), `.gitignore` (`**/generated/`), `Dockerfile.api`.
- Why fragile: The generated client (≈38 MB) is gitignored and required before build/lint; a stale/missing generation breaks the API and IDE type resolution.
- Safe modification: Ensure every build/lint entrypoint runs `prisma generate` first (verify `Dockerfile.api` and `.github/workflows/ci.yml` do).

## Scaling Limits

- Current capacity: Single-region VPS deployment per `.github/workflows/cd.yml` (numeric host in build args).
- Limit: In-process state prevents horizontal scaling — `SystemSettingsService.cachedSettings` (`system-settings.service.ts` lines 12–14) and `PasswordRecoveryService.otpStore` (`password-recovery.service.ts` line 12) are per-instance, and sessions never expire or get cleaned up.
- Scaling path: Move settings cache and OTP state to Redis (already used for the socket adapter and BullMQ), add session TTL/cleanup, and make settlement idempotent so multiple API replicas can run.

## Dependencies at Risk

**`multer` `^1.4.5-lts.1`:**
- Risk: End-of-life 1.x line with known advisories; used for all multipart uploads.
- Impact: Upload parsing vulnerabilities.
- Migration plan: Upgrade to `multer` 2.x (Nest `FileInterceptor` compatible) and re-test uploads.

**ESLint version split:**
- Risk: Root pins `eslint ~8.57.0` (EOL) while `@eslint/js ^9.18.0` and `typescript-eslint ^8.20.0` expect ESLint 9.
- Files: `package.json`; `apps/api/eslint.config.mjs`.
- Migration plan: Align on ESLint 9 flat config across the workspace.

**Bleeding-edge framework combinations:**
- Risk: `next ~16.0.1`, `react 19.1.0`, `eslint-config-expo`, `nativewind` (with a forced `tailwindcss 3.4.19` override in `package.json` `pnpm.overrides`), and `react-simple-maps ^3.0.0` (React 19 peer risk).
- Impact: Peer-dep churn, subtle runtime issues in `apps/website`/`apps/mobile`.
- Migration plan: Pin and periodically reassess; track React 19-compatible versions.

**Wildcard dependency version:**
- Risk: `@nestjs/mapped-types: "*"` in `package.json` resolves unpredictably across installs.
- Migration plan: Pin to a specific minor range.

**Unmaintained mobile icon package:**
- Risk: `heroicons-react` (in `apps/mobile/package.json`) is abandoned; `react-native-heroicons` is also present.
- Migration plan: Standardize on `react-native-heroicons`/`@expo/vector-icons` and remove the unused package.

## Missing Critical Features

**Automated test execution in CI:**
- Problem: The lint/test step is commented out in `.github/workflows/ci.yml`; pipelines only install and build images.
- Blocks: Any regression protection; PRs merge unchecked.

**Test suite for core domains:**
- Problem: Only scaffold tests exist (`apps/api/src/app.controller.spec.ts`, `apps/api/test/app.e2e-spec.ts`); no jest config is committed at any level, and `apps/mobile` has no `test` script.
- Blocks: Safe refactoring of payments, settlement, auth, and RBAC.

**Idempotency and reconciliation for payments:**
- Problem: Deposits/withdrawals/transfers have no idempotency keys or reconciliation job; webhook handler (`payments.service.ts` `handleWebhook`) only matches `transfer.*` events and silently returns for unknown events.
- Blocks: Reliable recovery from duplicated/out-of-order gateway events.

**Observability and error tracking:**
- Problem: No error-tracking integration; error handling relies on `console.error` (e.g. `mail.service.ts`, `notifications.service.ts`, `disputes.service.ts`) alongside the Nest `Logger`.
- Blocks: Production incident diagnosis and alerting.

**Account security controls:**
- Problem: Admin PIN verification is disabled (`auth.service.ts` lines 225–235); no per-account login lockout (only a global 100 req/min throttler in `app.module.ts` lines 42–51); password reset does not revoke sessions.
- Blocks: Defense against credential stuffing and session hijacking after reset.

## Test Coverage Gaps

**API business logic (majority untested):**
- What's not tested: Contests/escrow settlement, voting and disputes, payments/webhooks, RBAC guards, auth refresh/session handling, file uploads.
- Files: `apps/api/src/modules/**` with the sole unit spec at `apps/api/src/app.controller.spec.ts`.
- Risk: Financial and access-control regressions ship undetected.
- Priority: High.

**Web application:**
- What's not tested: Auth token lifecycle, API client refresh queue (`apps/website/src/lib/api/client.ts`), dashboard permission gating.
- Files: `apps/website/src/**`.
- Risk: Silent auth/redirect breakage and privilege display bugs.
- Priority: Medium.

**Mobile application:**
- What's not tested: Session/token persistence, API retry/refresh (`apps/mobile/services/api.ts`, `apps/mobile/services/sessionStore.ts`), offline/maintenance handling.
- Files: `apps/mobile/services/**`, `apps/mobile/hooks/api/**`.
- Risk: Broken auth/refresh flows and stale state on release.
- Priority: Medium.

---

*Concerns audit: 2026-09-29*
