# Codebase Structure

**Analysis Date:** 2026-09-29

## Directory Layout

```
skillgap/
├── apps/
│   ├── api/            # NestJS backend (modular monolith)
│   ├── website/        # Next.js 16 admin web app
│   └── mobile/         # Expo / React Native app
├── libs/
│   ├── shared/         # Shared TS interfaces (`@skillgap/interfaces`)
│   └── api/            # API data-access lib (stub)
├── docker/             # nginx + ssl configs
├── scripts/            # deploy.sh
├── assets/             # app icon / splash assets
├── .github/workflows/  # ci.yml, cd.yml
├── .husky/             # git hooks
├── .planning/          # GSD planning + codebase docs
├── docker-compose.yml          # postgres + redis (local dev)
├── docker-compose.staging.yml  # staging stack
├── docker-compose.prod.yml     # production stack
├── Dockerfile.api / Dockerfile.api.dev
├── Dockerfile.web / Dockerfile.web.dev
├── justfile            # PowerShell task shortcuts
├── nx.json             # Nx plugin + target configuration
├── package.json        # workspace scripts, shared deps
├── pnpm-workspace.yaml # workspace globs (apps/*, libs/*)
└── tsconfig.base.json  # root path aliases
```

## Directory Purposes

**`apps/api/`** (`@skillgap/api`):
- Purpose: REST + WebSocket backend for all clients
- Contains: NestJS source, Prisma schema/migrations, seed, e2e tests, Dockerfiles
- Key files: `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/prisma/prisma.service.ts`, `apps/api/prisma/schema.prisma`

**`apps/api/src/modules/`:**
- Purpose: one folder per bounded capability
- Contains: 23 feature modules — `auth`, `users`, `activity`, `roles`, `permissions`, `contests`, `payments`, `notifications`, `disputes`, `earnings`, `donors`, `transactions`, `categories`, `mail`, `queue`, `events`, `rewards`, `blocks`, `admin-invites`, `dashboard`, `system-settings`, `media`, `donors`
- Pattern: `<feature>.module.ts` + `.controller.ts` + `.service.ts`; larger modules add `controllers/`, `services/`, `dto/`, `guards/`, `strategies/`, `entities/`, `processors/`, `adapters/`, `filters/`

**`apps/api/src/common/`:**
- Purpose: cross-cutting Nest building blocks
- Contains: `cache/`, `decorators/`, `dto/`, `interceptors/`, `interfaces/`, `pipes/`, `utils/`, `validators/`
- Key files: `apps/api/src/common/interceptors/transform.interceptor.ts`, `apps/api/src/common/interceptors/maintenance.interceptor.ts`, `apps/api/src/common/cache/cache.module.ts`

**`apps/api/src/prisma/`:**
- Purpose: Prisma integration
- Key files: `apps/api/src/prisma/prisma.service.ts`, `apps/api/src/prisma/prisma.module.ts`

**`apps/api/src/generated/`:**
- Purpose: generated Prisma client (`@skillgap/prisma` alias)
- Contains: `client/`, `client/runtime/`
- Generated: Yes — do not hand-edit

**`apps/api/prisma/`:**
- Purpose: database schema, migrations, seed
- Key files: `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts`, `apps/api/prisma/migrations/` (39 migrations)

**`apps/website/`** (`@skillgap/web`):
- Purpose: Next.js App Router admin dashboard + public marketing pages
- Key files: `apps/website/src/app/layout.tsx`, `apps/website/src/app/providers.tsx`, `apps/website/src/middleware.ts`, `apps/website/src/lib/api/client.ts`

**`apps/website/src/app/`:**
- Purpose: route groups and page composition
- Contains: `(external)/` public pages (`about`, `policy`, `terms`, `app-rules`, `code-of-conduct`, `delete-account`, `support-chat`) and `(main)/` auth + `dashboard/` admin areas
- Key files: `apps/website/src/app/(main)/dashboard/layout.tsx`, `apps/website/src/app/(main)/dashboard/page.tsx`

**`apps/website/src/components/`:**
- Purpose: reusable UI
- Contains: `ui/` (53 shadcn-style primitives), `data-table/`, `auth/`, `landing/`, `shared/`

**`apps/website/src/hooks/`:**
- Purpose: React hooks; server state lives in `hooks/api/queries/*` keyed by `hooks/api/keys.ts`

**`apps/website/src/lib/`:**
- Purpose: non-React utilities
- Contains: `api/` (`client.ts`, `endpoints.ts`), `auth/` (`token-storage.ts`, `user-storage.ts`), `preferences/`, `fonts/`, `utils.ts`, `constants.ts`

**`apps/website/src/providers/`, `contexts/`, `stores/`:**
- Purpose: app-wide providers (`query-provider.tsx`, `socket-provider.tsx`), auth context (`contexts/auth-context.tsx`), Zustand preferences store (`stores/preferences/`)

**`apps/website/src/server/`:**
- Purpose: Next server actions (`server-actions.ts`, e.g. `getPreference`)

**`apps/mobile/`** (`@skillgap/mobile`):
- Purpose: Expo Router React Native client
- Key files: `apps/mobile/app/_layout.tsx`, `apps/mobile/app/index.tsx`, `apps/mobile/services/api.ts`, `apps/mobile/app.json`, `apps/mobile/babel.config.js`, `apps/mobile/tailwind.config.js`

**`apps/mobile/app/`:**
- Purpose: file-based routes
- Contains: `(tabs)/` group with `auth/`, `mainApp/`, `components/` (contest create flow, wallet), `splashScreen.tsx`

**`apps/mobile/services/`:**
- Purpose: API + device + session services (`api.ts`, `authSession.ts`, `sessionStore.ts`, `queryClient.ts`, `contest.ts`, `user.ts`, `notification.ts`)

**`apps/mobile/components/`:**
- Purpose: shared UI (`common/`, `shared/`, `tabs-ui/`, `ui/`)

**`apps/mobile/hooks/`:**
- Purpose: socket/theme/context hooks (`SocketProvider.tsx`, `useSocket.ts`, `useDisputes`-style domain hooks, `api/queries`, `api/mutations`)

**`libs/shared/`:**
- Purpose: shared TypeScript contracts
- Key files: `libs/shared/interfaces/src/index.ts` (`PaginatedResult<T>`)

**`libs/api/data-access/`:**
- Purpose: reserved API data-access library
- Key files: `libs/api/data-access/src/index.ts` (currently empty)

## Key File Locations

**Entry Points:**
- `apps/api/src/main.ts`: API bootstrap (CORS, WS adapter, prefix/versioning, pipes, interceptors, shutdown)
- `apps/api/src/app.module.ts`: root module wiring modules + global guards/interceptor
- `apps/website/src/app/layout.tsx`: web root layout
- `apps/website/src/app/(main)/dashboard/layout.tsx`: admin shell + JWT role gate
- `apps/mobile/app/_layout.tsx`: mobile root layout
- `apps/mobile/index.js`: Expo entry (`"main"` in `apps/mobile/package.json`)

**Configuration:**
- `package.json`: workspace scripts (`dev:*`, `build:*`, `test:*`, `lint:*`, `prisma:*`)
- `nx.json`: Nx plugins/targets (next, expo, react-native, jest, eslint, docker)
- `tsconfig.base.json`: path aliases
- `pnpm-workspace.yaml`: workspace globs
- `apps/website/src/config/app-config.ts`: app metadata
- `apps/website/src/lib/api/endpoints.ts`: API endpoint registry
- `apps/api/src/common/cache/cache.module.ts`, `apps/api/src/modules/queue/queue.module.ts`: Redis config

**Core Logic:**
- `apps/api/src/modules/contests/contests.service.ts`: contest lifecycle, settlement, disputes
- `apps/api/src/modules/auth/auth.service.ts`: registration/login/session logic
- `apps/api/src/modules/payments/payments.service.ts`: payments/withdrawals
- `apps/api/src/modules/events/events.gateway.ts`: realtime events
- `apps/website/src/lib/api/client.ts`: web HTTP + refresh handling
- `apps/mobile/services/api.ts`: mobile HTTP wrapper

**Testing:**
- `apps/api/src/**/*.spec.ts` (Jest, `rootDir: src`, `testRegex: .*\.spec\.ts$`)
- `apps/api/test/jest-e2e.json`: e2e Jest config
- `apps/api/src/app.controller.spec.ts`: example spec

## Naming Conventions

**Files:**
- NestJS: kebab-case with role suffix — `contests.controller.ts`, `contests.service.ts`, `contests.module.ts`, `voting-scheduler.service.ts`
- React/Next: kebab-case files for components (`app-sidebar.tsx`, `use-data-table-instance.ts`); route folders are kebab-case (`roles-permissions`, `system-settings`)
- Mobile screens: camelCase (`createPin.tsx`, `accountSettings.tsx`); a few PascalCase components (`StepIndicator.tsx`, `SocketProvider.tsx`)
- Route group folders: parentheses — `(main)`, `(external)`, `(tabs)`

**Directories:**
- Feature modules: kebab-case (`admin-invites`, `system-settings`)
- Sub-layer folders: plural lowercase (`controllers`, `services`, `dto`, `guards`, `strategies`, `entities`)

**Symbols:**
- Classes: PascalCase (`ContestsService`, `TransformInterceptor`, `AuthProvider`)
- Methods/functions: camelCase (`createContest`, `getPublicContests`, `fetchWithRetry`)
- Constants: UPPER_SNAKE (`API_ENDPOINTS`, `PREFERENCE_DEFAULTS`, `queryKeys`, `ApiErrorCodes`)
- DTOs: PascalCase with `Dto` suffix (`CreateContestDto`, `LoginDto`)

## Where to Add New Code

**New API feature module:**
- Implementation: create `apps/api/src/modules/<feature>/` with `<feature>.module.ts`, `<feature>.controller.ts`, `<feature>.service.ts`, and a `dto/` folder; register it in `apps/api/src/app.module.ts` imports
- Real-time events: emit through `apps/api/src/modules/events/events.gateway.ts`
- Background work: add a processor under `apps/api/src/modules/queue/processors/` and register the queue in `apps/api/src/modules/queue/queue.module.ts`
- Data model: edit `apps/api/prisma/schema.prisma`, then create a migration under `apps/api/prisma/migrations/`
- Tests: co-locate `*.spec.ts` next to the source file

**New API endpoint on an existing module:**
- Add the route to the module's controller and the logic to its service; reuse DTOs in the module `dto/` folder; attach `@Public()`/`@MaintenanceExempt()` only when intentionally bypassing the global guards/interceptor

**New web page:**
- Public page: `apps/website/src/app/(external)/<route>/page.tsx`
- Authenticated admin page: `apps/website/src/app/(main)/dashboard/<route>/page.tsx` plus components in a sibling `_components/` folder
- Data fetching: add a query hook in `apps/website/src/hooks/api/queries/` and a key in `apps/website/src/hooks/api/keys.ts`
- UI primitives: `apps/website/src/components/ui/`

**New web component/hook/util:**
- Components: `apps/website/src/components/<category>/`
- Hooks: `apps/website/src/hooks/`
- Utilities: `apps/website/src/lib/`

**New mobile screen:**
- Add a file under `apps/mobile/app/(tabs)/<area>/` following Expo Router conventions; put domain logic in `apps/mobile/services/<domain>.ts` and hooks in `apps/mobile/hooks/`

**Shared contracts:**
- Add cross-app types to `libs/shared/interfaces/src/index.ts` (imported as `@skillgap/interfaces`)

## Special Directories

**`apps/api/src/generated/`:**
- Purpose: Prisma client output
- Generated: Yes (via `prisma generate`)
- Committed: Yes

**`apps/api/dist/`, `apps/mobile/dist/`, `dist/`, `.nx/cache/`:**
- Purpose: build artifacts and Nx cache
- Generated: Yes
- Committed: No (gitignored)

**`apps/api/dataset/`:**
- Purpose: seed/reference data used by scripts
- Generated: No
- Committed: Yes

**`.planning/codebase/`:**
- Purpose: GSD codebase map documents consumed by plan/execute workflows
- Generated: Yes (by `/gsd-map-codebase`)
- Committed: Yes

**Backup files (`*.bak`):**
- Examples: `apps/mobile/app/index.tsx.bak`, `apps/mobile/app/(tabs)/mainApp/notification.tsx.bak`, `apps/mobile/metro.config.js.bak`, `apps/website/src/proxy.disabled.ts`
- Purpose: stale/disabled code retained in-tree
- Recommendation: remove before adding new code to the same areas

---

*Structure analysis: 2026-09-29*
