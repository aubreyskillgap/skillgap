<!-- refreshed: 2026-09-29 -->
# Architecture

**Analysis Date:** 2026-09-29

## System Overview

Skillgap is a single Nx + pnpm monorepo containing three deployable applications and two shared libraries. The backend is a NestJS modular monolith; the two clients (Next.js admin web + Expo mobile) consume the same versioned REST API and Socket.IO gateway.

```text
┌───────────────────────────────────────────────────────────────────────────────┐
│                            Client Applications                                 │
├──────────────────────────────┬──────────────────────────────┬─────────────────┤
│  Admin Web (Next.js 16)      │  Mobile App (Expo / RN)       │  (other)        │
│  `apps/website/src`          │  `apps/mobile`                │                 │
│  App Router + TanStack Query │  Expo Router + TanStack Query │                 │
│  axios client + token refresh│  fetch Api class + session    │                 │
└───────────────┬──────────────┴───────────────┬──────────────┴─────────────────┘
                │ HTTPS /api/v1                 │ HTTPS /api/v1
                ▼                               ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                    Backend API — NestJS modular monolith                       │
│                              `apps/api/src`                                    │
│  Global guards: JwtAuthGuard → RolesGuard → PermissionsGuard → ThrottlerGuard │
│  Global interceptors: TransformInterceptor, MaintenanceInterceptor            │
│  Feature modules: auth, contests, payments, notifications, disputes, ...      │
└───────┬───────────────────────────┬───────────────────────┬───────────────────┘
        │                           │                       │
        ▼                           ▼                       ▼
┌──────────────────┐      ┌──────────────────┐    ┌──────────────────────────┐
│  PostgreSQL      │      │  Redis           │    │  External Services        │
│  via Prisma 7    │      │  cache + BullMQ  │    │  Cloudinary, SMTP,        │
│  `apps/api/prisma`│     │  + Socket.IO     │    │  Expo Push, Payments      │
└──────────────────┘      └──────────────────┘    └──────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Workspace root | Nx task orchestration, pnpm workspaces, shared TS paths | `package.json`, `nx.json`, `pnpm-workspace.yaml`, `tsconfig.base.json` |
| API bootstrap | Nest app factory, CORS, global prefix/versioning, ValidationPipe, interceptors, WS adapter | `apps/api/src/main.ts` |
| API root module | Wires every feature module + global guards/interceptor providers | `apps/api/src/app.module.ts` |
| Prisma service | Postgres connection via `@prisma/adapter-pg` pool, `$connect`/`$disconnect` lifecycle | `apps/api/src/prisma/prisma.service.ts` |
| Global cache | Redis-backed `CacheModule` registered `@Global` | `apps/api/src/common/cache/cache.module.ts` |
| Queue module | BullMQ root config + `email` queue registration | `apps/api/src/modules/queue/queue.module.ts` |
| Events gateway | Socket.IO gateway (namespaces `contests|notifications|disputes`), presence, token revalidation | `apps/api/src/modules/events/events.gateway.ts` |
| Web app shell | Root layout, theme boot, providers nesting | `apps/website/src/app/layout.tsx`, `apps/website/src/app/providers.tsx` |
| Web HTTP client | axios instance, bearer injection, 401 refresh + retry queue | `apps/website/src/lib/api/client.ts` |
| Web route guard | Cookie-based middleware for `/dashboard` vs `/auth/*` | `apps/website/src/middleware.ts` |
| Web server layout guard | Decodes JWT cookie, blocks non-admin roles, reads prefs | `apps/website/src/app/(main)/dashboard/layout.tsx` |
| Mobile root layout | Expo Router stack, push registration, maintenance gate, toast | `apps/mobile/app/_layout.tsx` |
| Mobile API layer | Static `API` class (GET/POST/PATCH/DELETE) with retry + auth header | `apps/mobile/services/api.ts` |
| Shared interfaces | Cross-app pagination contract | `libs/shared/interfaces/src/index.ts` |

## Pattern Overview

**Overall:** Nx monorepo of a NestJS modular monolith backend with two independent thin clients sharing a single versioned HTTP/WebSocket API.

**Key Characteristics:**
- **Monorepo workspace:** pnpm workspaces (`apps/*`, `libs/*`) driven by Nx plugins for Next, Expo, React Native, Jest, ESLint, and Docker (`nx.json`).
- **Modular monolith:** every API capability is a self-contained NestJS module under `apps/api/src/modules/<feature>/`.
- **Global cross-cutting concerns:** auth, roles, permissions, and throttling are registered once as `APP_GUARD`; response shaping and maintenance mode as `APP_INTERCEPTOR` (`apps/api/src/app.module.ts`).
- **Versioned API:** URI versioning with default `v1` and global prefix `api` → base URL `/api/v1` (`apps/api/src/main.ts`).
- **Realtime via Redis-backed Socket.IO:** horizontally scalable WS adapter (`apps/api/src/modules/events/adapters/redis-io.adapter.ts`).
- **Layered clients:** clients never talk to Prisma; they consume the REST API and invalidate TanStack Query caches on socket events.

## Layers

**API — Presentation (Controllers):**
- Purpose: HTTP/WS endpoint definitions, DTO binding, guard attachment
- Location: `apps/api/src/modules/*/*.controller.ts`, `apps/api/src/modules/*/controllers/`, `apps/api/src/modules/events/events.gateway.ts`
- Contains: `@Controller` classes, route decorators, `@UseGuards`, `@UseInterceptors`
- Depends on: services, DTOs, guards
- Used by: clients over HTTP

**API — Application (Services):**
- Purpose: business logic, orchestration, Prisma access
- Location: `apps/api/src/modules/*/*.service.ts`, `apps/api/src/modules/contests/services/`, `apps/api/src/modules/disputes/services/`
- Contains: `@Injectable` classes injected into controllers and each other
- Depends on: `PrismaService`, other modules, cache, queues
- Used by: controllers, gateways, other services

**API — Data (Prisma):**
- Purpose: typed DB access and schema/migrations
- Location: `apps/api/src/prisma/prisma.service.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`
- Contains: `PrismaService` (global), generated client at `apps/api/src/generated/client` aliased as `@skillgap/prisma`
- Depends on: PostgreSQL
- Used by: all services

**API — Common (Cross-cutting):**
- Purpose: reusable decorators, interceptors, pipes, validators, DTOs, utils
- Location: `apps/api/src/common/`
- Contains: `Public`/`MaintenanceExempt`/`ResponseMessage` decorators, `TransformInterceptor`, `MaintenanceInterceptor`, `PaginationDto`, `Paginator`, `currency` utils, `FileValidationPipe`
- Depends on: Nest core
- Used by: feature modules

**Web — Routing & Layouts:**
- Purpose: App Router route groups and shells
- Location: `apps/website/src/app/`
- Contains: `(external)` public marketing/legal pages and `(main)` auth + dashboard admin area
- Depends on: server actions, hooks, components
- Used by: browser

**Web — Data & State:**
- Purpose: server-state via TanStack Query and client-state via Zustand
- Location: `apps/website/src/hooks/api/`, `apps/website/src/providers/`, `apps/website/src/contexts/`, `apps/website/src/stores/`
- Contains: query hooks per domain, `queryKeys` registry, `AuthProvider`, `SocketProvider`, preferences store
- Depends on: `lib/api/client.ts`
- Used by: pages and components

**Mobile — Routing & Screens:**
- Purpose: Expo Router file-based navigation and screen composition
- Location: `apps/mobile/app/`, `apps/mobile/components/`
- Contains: `(tabs)` group (auth, mainApp, contest, wallet, components)
- Depends on: services, hooks, Zustand stores
- Used by: native runtime

**Mobile — Services:**
- Purpose: API access and device/session utilities
- Location: `apps/mobile/services/`
- Contains: `api.ts`, `authSession.ts`, `sessionStore.ts`, `queryClient.ts`, `notification.ts`, `contest.ts`, `user.ts`
- Depends on: `EXPO_PUBLIC_BASE_API_URL`, AsyncStorage
- Used by: screens and hooks

**Shared Libraries:**
- Purpose: cross-app contracts
- Location: `libs/shared/interfaces/src/index.ts`, `libs/api/data-access/src/index.ts`
- Contains: `PaginatedResult<T>` interface; data-access lib is currently a stub
- Depends on: none
- Used by: API (`@skillgap/interfaces` path alias)

## Data Flow

### Primary Request Path (HTTP)

1. Client calls base URL `/api/v1/<resource>` (web: `apps/website/src/lib/api/client.ts`; mobile: `apps/mobile/services/api.ts`).
2. Request passes global guards in order — `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `ThrottlerGuard` (`apps/api/src/app.module.ts`).
3. Route handler in the owning module's controller binds a DTO with the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) (`apps/api/src/main.ts`).
4. Controller delegates to its service, which uses `PrismaService` for Postgres reads/writes.
5. `MaintenanceInterceptor` short-circuits non-exempt routes when maintenance mode is on (`apps/api/src/common/interceptors/maintenance.interceptor.ts`).
6. `TransformInterceptor` wraps output as `{ success, message, data }` (`apps/api/src/common/interceptors/transform.interceptor.ts`).
7. Client unwraps the envelope and stores result in TanStack Query cache.

### Realtime Path (WebSocket)

1. Server gateway listens on namespaces `contests`, `notifications`, `disputes` with JWT + throttler guards (`apps/api/src/modules/events/events.gateway.ts`).
2. `RedisIoAdapter` connects the Socket.IO server to Redis for multi-instance fan-out (`apps/api/src/modules/events/adapters/redis-io.adapter.ts`).
3. Services emit domain events through `EventsGateway` / `PresenceService` (e.g. balance, notification, leaderboard, permissions changes).
4. Client socket providers listen and invalidate query caches — web `SocketProvider` (`apps/website/src/providers/socket-provider.tsx`), mobile hooks (`apps/mobile/hooks/useSocket.ts`, `apps/mobile/hooks/SocketProvider.tsx`).

### Async Email Path

1. A service calls `MailService`, which enqueues a job on the `email` BullMQ queue (`apps/api/src/modules/mail/mail.service.ts`).
2. `EmailProcessor` consumes the job and renders Handlebars templates (`apps/api/src/modules/queue/processors/email.processor.ts`, templates in `apps/api/src/modules/mail/templates/`).
3. Delivery uses nodemailer with SMTP config from environment.

### Authentication Path

1. `POST /api/v1/auth/register|login` are `@Public()` and `@MaintenanceExempt()` (`apps/api/src/modules/auth/auth.controller.ts`).
2. `AuthService` validates credentials (argon2), issues access + refresh JWTs, persists sessions, and records activity.
3. `JwtStrategy` and `RefreshTokenStrategy` validate tokens (`apps/api/src/modules/auth/strategies/`).
4. Web stores tokens via `apps/website/src/lib/auth/token-storage.ts` and guards `/dashboard` in `apps/website/src/middleware.ts`; the dashboard layout additionally decodes the JWT to enforce non-`user` roles.

**State Management:**
- Web: TanStack Query for server state, Zustand preferences store (`apps/website/src/stores/preferences/preferences-store.ts`), React context for auth/socket.
- Mobile: Zustand session/maintenance/profile-modal stores (`apps/mobile/services/sessionStore.ts`, `maintenanceStore.ts`, `profileModalStore.ts`) + TanStack Query.

## Key Abstractions

**NestJS Feature Module:**
- Purpose: encapsulates one bounded capability (controller + service + DTO + module)
- Examples: `apps/api/src/modules/contests/`, `apps/api/src/modules/payments/`, `apps/api/src/modules/disputes/`
- Pattern: `@Module({ imports, controllers, providers, exports })`; larger modules split into `controllers/`, `services/`, `dto/` subfolders (e.g. `apps/api/src/modules/contests/`)

**Global Guard Chain:**
- Purpose: uniform authentication/authorization/throttling
- Examples: `apps/api/src/modules/auth/guards/jwt.guard.ts`, `apps/api/src/modules/roles/guards/roles.guard.ts`, `apps/api/src/modules/permissions/guards/permissions.guard.ts`
- Pattern: `APP_GUARD` providers; opt out with `@Public()`

**Response Envelope + Message Decorator:**
- Purpose: consistent `{ success, message, data }` contract
- Examples: `apps/api/src/common/interceptors/transform.interceptor.ts`, `apps/api/src/common/decorators/response-message.decorator.ts`

**Client Query Registry:**
- Purpose: centralized TanStack Query cache keys per domain
- Examples: `apps/website/src/hooks/api/keys.ts`, `apps/website/src/hooks/api/queries/*.ts`

**Mobile Static API Class:**
- Purpose: minimal retry-capable HTTP wrapper shared by all services
- Examples: `apps/mobile/services/api.ts` (`ApiErrorCodes`, `fetchWithRetry`)

## Entry Points

**API server:**
- Location: `apps/api/src/main.ts`
- Triggers: `nx start:dev @skillgap/api` / `node dist/main`
- Responsibilities: create app, CORS, WS adapter, prefix/versioning, pipes, interceptors, graceful shutdown

**Web app:**
- Location: `apps/website/src/app/layout.tsx` (root), `apps/website/src/app/(external)/page.tsx` (public landing), `apps/website/src/app/(main)/dashboard/page.tsx` (admin)
- Triggers: `nx dev @skillgap/web` (port 3001)
- Responsibilities: HTML shell, theme boot, provider tree, middleware route gating

**Mobile app:**
- Location: `apps/mobile/app/_layout.tsx`, `apps/mobile/app/index.tsx`, tab layouts under `apps/mobile/app/(tabs)/`
- Triggers: `pnpm start` / `nx start @skillgap/mobile`
- Responsibilities: navigation stack, session bootstrap, push token registration, maintenance screen

## Architectural Constraints

- **Threading:** Node.js single-threaded event loop; BullMQ worker (`EmailProcessor`) runs in-process; Socket.IO validation uses a 5-minute `setInterval` timer.
- **Global state:** `@Global()` modules provide singletons — `PrismaModule` (`apps/api/src/prisma/prisma.module.ts`), `GlobalCacheModule` (`apps/api/src/common/cache/cache.module.ts`), `QueueModule` (`apps/api/src/modules/queue/queue.module.ts`), `EventsModule` (`apps/api/src/modules/events/events.module.ts`). Web singletons: `apiClient` (`apps/website/src/lib/api/client.ts`), `TokenStorage`. Mobile: static `SessionStore`/`maintenanceStore`.
- **Import aliases:** root `tsconfig.base.json` maps `@skillgap/interfaces`, `@skillgap/api-data-access`, `@skillgap/prisma`; website uses `@/*` → `apps/website/src/*`; mobile uses `@/*` via babel module resolver.
- **Circular imports:** `EventsModule` is `@Global` and imported by many feature modules (`auth`, `contests`, etc.); feature modules also import each other (`contests` → `disputes`, `media`, `blocks`, `notifications`, `system-settings`). Watch for import cycles when adding cross-module calls.
- **API versioning:** default `v1`; clients hardcode the `/api/v1` base.
- **Persistence coupling:** `PrismaService` extends the client generated from `apps/api/prisma/schema.prisma`; schema changes require migrations under `apps/api/prisma/migrations/`.
- **Secrets:** configuration is loaded from `.env` / `../../.env` (`apps/api/src/app.module.ts`); never hardcode credentials.

## Anti-Patterns

### Business logic in controllers

**What happens:** Controllers parse query params and pass primitives to services (e.g. `apps/api/src/modules/contests/contests.controller.ts` parses `page`/`limit` inline).
**Why it's wrong:** Duplicates parsing/validation that belongs in DTOs, and bypasses class-validator guarantees.
**Do this instead:** Use DTOs with `class-validator`/`class-transformer` (as in `apps/api/src/modules/auth/dto/`) so the global `ValidationPipe` validates input.

### Direct Prisma access from clients

**What happens:** Each client exposes its own HTTP wrapper (`apps/website/src/lib/api/client.ts`, `apps/mobile/services/api.ts`) with independent retry/refresh logic.
**Why it's wrong:** Auth/refresh and error semantics can drift between web and mobile.
**Do this instead:** Keep the REST contract stable and centralize shared response/pagination types in `libs/shared/interfaces/src/index.ts`.

### Legacy/dead route duplication

**What happens:** Duplicate auth route trees exist (`apps/website/src/app/(main)/auth/v1/*` and `v2/*`) and backup files remain (`apps/mobile/app/index.tsx.bak`, `apps/mobile/app/(tabs)/mainApp/notification.tsx.bak`).
**Why it's wrong:** Confusing entry points and dead code inflate the surface area.
**Do this instead:** Delete superseded routes/files rather than leaving them alongside active ones.

### Inline literal query keys

**What happens:** Socket handlers invalidate with literal arrays (e.g. `['leaderboard']` in `apps/website/src/providers/socket-provider.tsx`) plus fallbacks like `queryKeys.auth?.currentUser || ['user']`.
**Why it's wrong:** Keys can silently diverge from `apps/website/src/hooks/api/keys.ts`, breaking cache invalidation.
**Do this instead:** Import and use the `queryKeys` registry exclusively.

## Error Handling

**Strategy:** Nest built-in HTTP exceptions thrown from services/guards, mapped to a uniform response envelope; WS errors via a dedicated filter.

**Patterns:**
- `throw new ServiceUnavailableException(...)` for maintenance mode (`apps/api/src/common/interceptors/maintenance.interceptor.ts`)
- Controller-scoped guards via `@UseGuards(JwtAuthGuard)` (e.g. `apps/api/src/modules/contests/contests.controller.ts`) plus global guards
- WS exception filter `WsExceptionFilter` applied on the gateway (`apps/api/src/modules/events/filters/ws-exception.filter.ts`)
- Web client centralizes 401 refresh-and-retry with a failed-request queue (`apps/website/src/lib/api/client.ts`)
- Mobile wraps fetch with `ApiErrorCodes` classification and retry (`apps/mobile/services/api.ts`)

## Cross-Cutting Concerns

**Logging:** Nest `Logger` in the gateway; `console.log` in `main.ts` and the email processor. Mobile has a dedicated `apps/mobile/services/logger.ts`.
**Validation:** Global `ValidationPipe` (whitelist + forbidNonWhitelisted + transform) in `apps/api/src/main.ts`; DTOs under each module's `dto/` folder; custom `Match` validator in `apps/api/src/common/validators/match.decorator.ts`.
**Authentication:** JWT access + refresh via Passport strategies (`apps/api/src/modules/auth/strategies/`); proactive token refresh on the web; persisted sessions in Postgres; WS JWT guard for sockets.

---

*Architecture analysis: 2026-09-29*
