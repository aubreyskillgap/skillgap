# External Integrations

**Analysis Date:** 2026-09-29

## APIs & External Services

**Payments (Nigeria):**
- Paystack - Deposits, transfers/withdrawals, bank list, account resolution, transfer recipients
  - Implementation: direct `fetch` calls to `https://api.paystack.co/*` (no SDK) in `apps/api/src/modules/payments/payments.service.ts`
  - Endpoints used: `/transaction/initialize` (:45), `/transaction/verify/:reference` (:86), `/transferrecipient` (:144, :170), `/bank?currency=NGN` (:185), `/bank/resolve` (:201), `/balance` (:275), `/transfer` (:284), `/transfer/finalize_transfer` (:624), `/transfer/verify/:reference` (:685)
  - Auth: `Authorization: Bearer <secret>` where secret = `SystemSettings.paystackSecretKey` → fallback env `PAYSTACK_SECRET_KEY` (`apps/api/src/modules/payments/payments.service.ts:26`)
  - Callback: `SystemSettings.paystackCallbackUrl` → env `PAYSTACK_CALLBACK_URL` → default `https://skillgap.co/payment-callback`
  - Client-side: mobile opens Paystack checkout WebView (`apps/mobile/app/(tabs)/components/wallet/deposit.tsx`), callback env `EXPO_PUBLIC_PAYSTACK_CALLBACK_URL`
  - Mobile also has a legacy direct Paystack helper in `apps/mobile/services/transaction.ts` using callback `https://skillgap.co/payments/callback`

**Media / Image Hosting:**
- Cloudinary - Profile photos, background images, contest images
  - SDK: `cloudinary` 2.5.1 (`apps/api/src/modules/media/media.service.ts`)
  - Auth: `SystemSettings.cloudinaryCloudName/ApiKey/ApiSecret` → fallback env `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - Upload folder transformations: `profile-photos`, `background-photos`, `image` (`apps/api/src/modules/media/media.service.ts:31-43`)
  - Public asset URLs are hardcoded in the web landing pages (`apps/website/src/components/landing/*.tsx`)

**Transactional Email:**
- SMTP (Nodemailer) - Welcome, password reset, admin invite, contest invite/result/status, transaction alerts
  - SDK: `nodemailer` 6.9.14 + `handlebars` 4.7.8 (`apps/api/src/modules/mail/mail.service.ts`)
  - Default host/port points to Mailtrap sandbox (`sandbox.smtp.mailtrap.io:2525`); fallback hardcoded credentials exist in `apps/api/src/modules/mail/mail.service.ts:31-32` (should be overridden by env)
  - Templates: `apps/api/src/modules/mail/templates/*.hbs` (compiled and copied at build via `apps/api/nest-cli.json`)
  - Delivery is asynchronous through a BullMQ `email` queue (`apps/api/src/modules/queue/processors/email.processor.ts`), 3 attempts with exponential backoff

**Push Notifications:**
- Expo Push Service - Mobile push notifications
  - SDK: `expo-server-sdk` 6.0.0 (`apps/api/src/modules/notifications/notifications.service.ts`)
  - Recipient tokens stored in `User.expoPushToken` (`apps/api/prisma/schema.prisma:69`); guarded with `Expo.isExpoPushToken`
  - Client registration: `apps/mobile/services/notification.ts`, `apps/mobile/services/notificationPermission.ts` (expo-notifications ~0.32.16)

**Customer Support / Live Chat:**
- Chatwoot (self-hosted) - Live chat, help center
  - Web/mobile widget: `@chatwoot/react-native-widget` 0.0.21 (`apps/mobile/app/(tabs)/components/helpCenter.tsx:124`, `baseUrl="https://chat.skillgap.co"`)
  - Deployment: `chatwoot/chatwoot:latest` + `chatwoot-worker` in `docker-compose.prod.yml:96-172`, Nginx route `chat.skillgap.co` → `http://chatwoot_app` (`docker/nginx/nginx.conf`)

## Data Storage

**Databases:**
- PostgreSQL 15
  - Production image includes pgvector: `pgvector/pgvector:pg15` (`docker-compose.prod.yml:19`); staging/dev use `postgres:15-alpine`
  - Connection: env `DATABASE_URL` (e.g. `postgresql://<user>:<pass>@db:5432/<db>?schema=public`)
  - Client: Prisma 7.2.0 with `PrismaPg` pool adapter and `pg` (`apps/api/src/prisma/prisma.service.ts`)
  - Schema/models: `apps/api/prisma/schema.prisma` (users, contests, transactions, disputes, rewards, audit logs, system settings, etc.)
  - Migrations & seed: `apps/api/prisma/migrations/`, `apps/api/prisma/seed.ts`
- Chatwoot uses its own PostgreSQL database (`chatwoot`) in the same Postgres instance (`docker-compose.prod.yml:117`)

**File Storage:**
- Cloudinary for user/contest media (no S3/disk storage integration detected)
- Local filesystem only for Nginx app-download artifacts (`/var/www/app-downloads`) and DB backups (`./backups/prod`, `./backups/staging`)

**Caching:**
- Redis 7 (`redis:7-alpine`)
  - Global cache via `cache-manager-redis-yet` (`apps/api/src/common/cache/cache.module.ts`)
  - BullMQ job queue backend (`apps/api/src/modules/queue/queue.module.ts`)
  - Socket.IO multi-instance adapter (`apps/api/src/modules/events/adapters/redis-io.adapter.ts`, `REDIS_URL`/`REDIS_HOST`/`REDIS_PORT`)

## Authentication & Identity

**Auth Provider:**
- Custom JWT authentication (NestJS)
  - Access tokens: signed with `JWT_ACCESS_SECRET`, expiry `1d` (`apps/api/src/modules/auth/auth.service.ts:396`)
  - Refresh tokens: signed with `JWT_REFRESH_SECRET`, expiry `7d`; sessions persisted in `UserSession` (`apps/api/prisma/schema.prisma:226`)
  - Guards: `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard` registered globally (`apps/api/src/app.module.ts:80-82`); WebSocket guard `WsJwtGuard` (`apps/api/src/modules/events/guards/ws-jwt.guard.ts`)
  - Password hashing: `argon2` (`apps/api/src/modules/auth/auth.service.ts`)
  - RBAC: `Role`, `Permission`, `UserRole`, `RolePermission`, `UserPermission` models (`apps/api/prisma/schema.prisma`)
- Web token storage: `apps/website/src/lib/auth/token-storage.ts` with axios interceptor refresh flow (`apps/website/src/lib/api/client.ts`)
- Mobile token storage: `apps/mobile/services/authSession.ts`, `apps/mobile/services/sessionStore.ts`
- Azure AD B2C config exists but is unused/dead: `apps/mobile/config.ts` declares `AUTHORITY_URL` and `CLIENT_ID` for `skillgapmobile.b2clogin.com`, but the module is not imported anywhere (grep shows only self-references)

## Monitoring & Observability

**Error Tracking:**
- None detected (no Sentry, Datadog, New Relic, or OpenTelemetry integration)

**Logs:**
- NestJS `Logger` in payment flows (`apps/api/src/modules/payments/payments.service.ts`)
- `console.log` / `console.error` throughout API modules and the queue processor
- Mobile client-side logger: `apps/mobile/services/logger.ts`
- Container logs collected via `docker compose logs` (`justfile:85`)

## CI/CD & Deployment

**Hosting:**
- Self-managed VPS (Ubuntu assumed) running Docker Compose, fronted by Nginx with Certbot TLS
- Domains: `skillgap.co` / `www.skillgap.co` (web), `api.skillgap.co` (API), `chat.skillgap.co` (Chatwoot)
- Staging API exposed at `http://76.13.252.153:3501/api/v1` (per `ci.yml` build arg)

**CI Pipeline:**
- GitHub Actions `.github/workflows/ci.yml`
  - Runs on push/PR to `main` and `develop`
  - Sets up pnpm + Node 20, installs `--frozen-lockfile`
  - Builds and pushes API and Web Docker images to Docker Hub (`docker/build-push-action@v5`) with GHA layer cache
  - Note: lint/test step is currently commented out (`ci.yml:37-38`)
- CD: `.github/workflows/cd.yml` triggers on CI completion, SCPs compose/deploy files to the VPS, logs into Docker Hub, and runs `scripts/deploy.sh <env>` over SSH

**Container images:**
- `Dockerfile.api` - multi-stage (deps → build → runner), builds `@skillgap/api` via Nx, runs `node dist/main.js` on port 3500
- `Dockerfile.web` - multi-stage Next.js standalone build, runs `node apps/website/server.js` on port 3000

## Environment Configuration

**Required env vars:**
- Database: `DATABASE_URL`
- Cache/queue/realtime: `REDIS_HOST`, `REDIS_PORT` (or `REDIS_URL`)
- Auth: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- App: `PORT`, `WEBSITE_URL`
- Throttling: `THROTTLE_TTL`, `THROTTLE_LIMIT`
- Payments: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL`
- Media: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- Email: `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`
- Web: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_DEBUG_AUTH`
- Mobile: `EXPO_PUBLIC_BASE_API_URL`, `EXPO_PUBLIC_PAYSTACK_CALLBACK_URL`
- Compose/infra: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DOCKER_USERNAME`, `BACKUP_SCHEDULE`, `BACKUP_KEEP_DAYS`
- Chatwoot: `CHATWOOT_SECRET_KEY_BASE`, `CHATWOOT_FRONTEND_URL`, `CHATWOOT_REDIS_URL`, `CHATWOOT_POSTGRES_HOST`, `CHATWOOT_POSTGRES_PORT`, `CHATWOOT_POSTGRES_DB`, `CHATWOOT_POSTGRES_USERNAME`, `CHATWOOT_POSTGRES_PASSWORD`
- CI/CD secrets (GitHub): `DOCKER_USERNAME`, `DOCKER_PASSWORD`, `SSH_HOST`, `SSH_USER`, `SSH_KEY`, `SSH_PASSPHRASE`

**Secrets location:**
- `.env` files (not read): root `.env`, `apps/api/.env`, `apps/mobile/.env`, `apps/website/.env.local`, `apps/website/.env.production`
- GitHub Actions repository secrets for Docker Hub and VPS SSH (`.github/workflows/*.yml`)
- Runtime-configurable Paystack/Cloudinary credentials stored encrypted in the `SystemSettings` DB row; encryption key derived from `DATABASE_URL` (`apps/api/src/modules/system-settings/system-settings.service.ts:18`)
- Note: `docker-compose.prod.yml` contains an inline database URL with embedded credentials for the Chatwoot database (values intentionally not reproduced here) — should be moved to env vars.

## Webhooks & Callbacks

**Incoming:**
- `POST /api/v1/payments/webhook` - Paystack webhook (`apps/api/src/modules/payments/payments.controller.ts:75-98`)
  - Public + maintenance-exempt route; verifies `x-paystack-signature` HMAC-SHA512 against `req.rawBody` using the Paystack secret key
  - Events handled: `transfer.success`, `transfer.failed`, `transfer.reversed` (`apps/api/src/modules/payments/payments.service.ts:529-619`)
- `GET /api/v1/payments/success` - Public payment-success HTML redirect page (deep-links to `myapp://redirect`)

**Outgoing:**
- Paystack API calls (initialize/verify/transfer) originated from the API on user actions
- Expo push notification dispatch from `apps/api/src/modules/notifications/notifications.service.ts`
- SMTP email dispatch via BullMQ processor

---

*Integration audit: 2026-09-29*
