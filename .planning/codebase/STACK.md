# Technology Stack

**Analysis Date:** 2026-09-29

## Languages

**Primary:**
- TypeScript 5.9.3 - All API, website, mobile, and shared library source (`apps/api/src`, `apps/website/src`, `apps/mobile`, `libs/shared`)
- JavaScript (CommonJS/ESM) - Config files (`commitlint.config.js`, `metro.config.js`), build tooling, and generated Prisma client

**Secondary:**
- Handlebars (`.hbs`) - Transactional email templates in `apps/api/src/modules/mail/templates/`
- SQL (PostgreSQL dialect) - Prisma migrations in `apps/api/prisma/migrations/`
- CSS / Tailwind directives - Web styling in `apps/website/src/styles/`
- YAML - CI/CD and container orchestration (`.github/workflows/*.yml`, `docker-compose*.yml`)

## Runtime

**Environment:**
- Node.js 20 (Docker base image `node:20-alpine` in `Dockerfile.api` and `Dockerfile.web`)
- API (`@skillgap/api`) listens on port `3500` (fallback in `apps/api/src/main.ts:24`)
- Web (`@skillgap/web`) runs on port `3000` in production, `3001` in dev (`apps/website/package.json`)
- No `.nvmrc`/`.node-version` file detected at repo root

**Package Manager:**
- pnpm 10.28.2 (locked in `package.json` `packageManager` field)
- Lockfile: present (`pnpm-lock.yaml`)
- Workspaces: `apps/*` and `libs/*` (`pnpm-workspace.yaml`)
- Monorepo orchestration: Nx 22.3.3 (`nx.json`, `api_project.json`)

## Frameworks

**Core:**
- NestJS 11.0.1 - API application (`apps/api/src/app.module.ts`)
- Next.js 16.1.6 - Marketing + dashboard web app (`apps/website`)
- Expo ~54.0.31 / React Native 0.81.5 - Mobile app (`apps/mobile`, Expo Router ~6.0.21)
- React 19.1.0 / React DOM 19.1.0 - Web and mobile UI runtime
- Prisma 7.2.0 - ORM and migration engine, with `@prisma/adapter-pg` driver adapter (`apps/api/src/prisma/prisma.service.ts`)
- Socket.IO 4.8.3 - Real-time events (`apps/api/src/modules/events/events.gateway.ts`, clients in `apps/website/src/hooks/use-socket.ts` and `apps/mobile/hooks/useSocket.ts`)

**Testing:**
- Jest 30 - API unit tests (`apps/api/package.json` jest config, `testRegex: .*\.spec\.ts$`)
- ts-jest 29.2.5 - TypeScript transform for Jest
- Supertest 7.0.0 - HTTP e2e/contract assertions (dev dependency)
- jest-expo ~54.0.1 - Mobile test preset (`apps/mobile/package.json`)

**Build/Dev:**
- Nx plugins: `@nx/eslint`, `@nx/jest`, `@nx/expo`, `@nx/react-native`, `@nx/next`, `@nx/docker`, `@nx/jest` (`nx.json`)
- TypeScript compiler `tsc` / `nest build` / `next build` / Expo Metro bundler
- ts-node / tsx - Script execution (seed, theme presets)
- Tailwind CSS 4.1.5 (`@tailwindcss/postcss` 4.1.18) - Web styling
- PostCSS 8.5.6 - Web CSS pipeline
- Babel (`babel-preset-expo`, `babel-plugin-react-compiler`) - Mobile + React Compiler

## Key Dependencies

**Critical:**
- `@prisma/client` 7.2.0 / `prisma` 7.2.0 - Database access for all models in `apps/api/prisma/schema.prisma`
- `@prisma/adapter-pg` 7.2.0 + `pg` 8.16.3 - Postgres connection pool adapter (`apps/api/src/prisma/prisma.service.ts`)
- `@nestjs/jwt` 11.0.0 + `passport-jwt` 4.0.1 + `@nestjs/passport` 11.0.5 - JWT auth (`apps/api/src/modules/auth/strategies/`)
- `argon2` 0.44.0 - Password hashing (API auth service)
- `ioredis` 5.9.2 + `redis` 5.10.0 - Redis clients
- `@nestjs/bullmq` 11.0.4 + `bullmq` 5.66.5 - Background email queue (`apps/api/src/modules/queue/`)
- `cache-manager` 7.2.8 + `cache-manager-redis-yet` 5.1.5 + `@nestjs/cache-manager` 3.1.0 - Redis-backed global cache (`apps/api/src/common/cache/cache.module.ts`)
- `@socket.io/redis-adapter` 8.3.0 - Multi-instance WebSocket fan-out (`apps/api/src/modules/events/adapters/redis-io.adapter.ts`)
- `class-validator` 0.14.2 + `class-transformer` 0.5.1 - DTO validation/transform (`apps/api/src/main.ts` global ValidationPipe)
- `@nestjs/throttler` 6.5.0 - Rate limiting global guard (`apps/api/src/app.module.ts`)
- `@nestjs/swagger` 11.2.5 + `swagger-ui-express` 5.0.1 - API docs
- `zod` 4.3.6 - Client-side + web form validation (`apps/website`, `apps/mobile`)
- `@tanstack/react-query` 5.90.x - Server state (web + mobile)
- `zustand` 5.0.x - Client state (web + mobile)

**Infrastructure:**
- `cloudinary` 2.5.1 - Media uploads (`apps/api/src/modules/media/media.service.ts`)
- `nodemailer` 6.9.14 + `handlebars` 4.7.8 - Email rendering/sending (`apps/api/src/modules/mail/mail.service.ts`)
- `expo-server-sdk` 6.0.0 - Expo push notifications (`apps/api/src/modules/notifications/notifications.service.ts`)
- `multer` 1.4.5-lts.1 - Multipart file upload handling
- `@nestjs/schedule` 6.1.1 + `@nestjs/event-emitter` 3.0.1 - Scheduled tasks and in-process events
- `date-fns` 3.6.0 - Date utilities

**UI / Frontend:**
- `radix-ui` 1.4.3, `lucide-react` 0.562.0, `class-variance-authority`, `clsx`, `tailwind-merge`, `sonner`, `vaul`, `cmdk`, `next-themes`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-hook-form` 7.71.x, `@hookform/resolvers`
- `recharts` 2.15.4, `react-simple-maps` 3.0.0, `react-scroll`, `react-fast-marquee`, `simple-icons`, `react-icons`
- `@dnd-kit/*` - Drag and drop (web)
- `@tanstack/react-table` 8.21.3 - Data tables (web dashboard)
- `nativewind` 2.0.11 + Tailwind CSS 3.4.17 - Mobile styling (note: pnpm override pins NativeWind's Tailwind to 3.4.19, `package.json`)
- `react-native-reanimated` ~4.1.1, `react-native-gesture-handler` ~2.28.0, `react-native-svg` 15.12.1, `expo-*` modules (`apps/mobile/package.json`)
- `axios` 1.13.4 - Web API client (`apps/website/src/lib/api/client.ts`)

## Configuration

**Environment:**
- API: `@nestjs/config` global module loads `.env` then `../../.env` (`apps/api/src/app.module.ts:38-41`); Prisma config loads the same paths via `dotenv` (`apps/api/prisma.config.ts`)
- Web: Next.js public env vars `NEXT_PUBLIC_*` (`apps/website/src/lib/api/client.ts`, `apps/website/src/hooks/use-socket.ts`)
- Mobile: Expo public env vars `EXPO_PUBLIC_*` (`apps/mobile/services/api.ts`, `apps/mobile/hooks/useSocket.ts`)
- `.env` files present (contents NOT read): root `.env`, `apps/api/.env`, `apps/mobile/.env`, `apps/website/.env.local`, `apps/website/.env.production`
- Runtime-configurable secrets: Paystack and Cloudinary credentials can be stored (encrypted) in the `SystemSettings` DB row instead of env (`apps/api/prisma/schema.prisma:537-544`, `apps/api/src/modules/system-settings/system-settings.service.ts`)

**Key env vars referenced by source:**
- Database: `DATABASE_URL`
- Redis: `REDIS_HOST`, `REDIS_PORT`, `REDIS_URL`
- App: `PORT`, `WEBSITE_URL`
- Auth: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (commented `ADMIN_PIN`, `SUPERADMIN_PIN`)
- Throttling: `THROTTLE_TTL`, `THROTTLE_LIMIT`
- Payments: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL`
- Media: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- Mail: `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`
- Web: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_DEBUG_AUTH`
- Mobile: `EXPO_PUBLIC_BASE_API_URL`, `EXPO_PUBLIC_PAYSTACK_CALLBACK_URL`
- Compose/infra: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DOCKER_USERNAME`, `BACKUP_SCHEDULE`, `BACKUP_KEEP_DAYS`, plus `CHATWOOT_*` (see INTEGRATIONS.md)

**Build:**
- `tsconfig.base.json` - Shared compiler options and path aliases: `@skillgap/interfaces` → `libs/shared/interfaces/src/index.ts`, `@skillgap/api-data-access` → `libs/api/data-access/src/index.ts`, `@skillgap/prisma` → `apps/api/src/generated/client`
- `apps/api/nest-cli.json` - Copies Prisma generated client and `.hbs` templates as build assets
- `nx.json` - Inferred targets for lint/test/dev/build via plugins
- `apps/website/biome.json` - Biome 2.3.8 lint/format config (web only; API uses ESLint + Prettier)
- `Dockerfile.api`, `Dockerfile.web`, `Dockerfile.api.dev`, `Dockerfile.web.dev` - Multi-stage container builds
- `docker-compose.yml` (local infra), `docker-compose.staging.yml`, `docker-compose.prod.yml`

**Code quality tooling:**
- Biome 2.3.8 - Web lint/format (`apps/website/biome.json`), run via `pnpm --filter @skillgap/web check`
- ESLint 8/9 + `eslint-plugin-prettier` + `eslint-config-prettier` - API/mobile lint
- Prettier 3.4.2 - API formatting (`apps/api/.prettierrc`)
- Husky 9 + lint-staged 15 - Git hooks (`.husky/pre-commit`, `.husky/commit-msg`)
- commitlint 20 + `@commitlint/config-conventional` - Conventional commits (`commitlint.config.js`)

## Platform Requirements

**Development:**
- Node.js 20 and pnpm 10.28.2 (`corepack enable` recommended)
- Docker + Docker Compose for Postgres 15 and Redis 7 (`docker-compose.yml`)
- Windows-friendly task runner: `just` (`justfile`, uses PowerShell shell)
- For mobile: Expo CLI, Android Studio / Xcode, EAS CLI (>= 16.9.0 per `apps/mobile/eas.json`)

**Production:**
- Docker images pushed to Docker Hub (`${DOCKER_USERNAME}/skillgap-api`, `${DOCKER_USERNAME}/skillgap-web`)
- VPS deployment via `scripts/deploy.sh` over SSH (`/var/www/skillgap/prod` and `/var/www/skillgap/staging`)
- Reverse proxy Nginx with Let's Encrypt/Certbot and domains `skillgap.co`, `api.skillgap.co`, `chat.skillgap.co` (`docker/nginx/nginx.conf`)
- PostgreSQL image `pgvector/pgvector:pg15` (prod), `postgres:15-alpine` (staging/dev)
- `prodrigestivill/postgres-backup-local:15-alpine` for scheduled DB backups

---

*Stack analysis: 2026-09-29*
