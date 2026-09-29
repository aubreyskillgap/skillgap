# Testing Patterns

**Analysis Date:** 2026-09-29

## Overview

Testing coverage in this monorepo is **minimal and effectively boilerplate-only**. Only the NestJS API has a working test setup. The website has no test framework configured at all, and the mobile app has a test dependency installed but no configuration or scripts.

| App | Framework | Config | Test files | Status |
|-----|-----------|--------|-----------|--------|
| `apps/api` | Jest + ts-jest | `jest` block in `apps/api/package.json`; e2e in `apps/api/test/jest-e2e.json` | 2 (`app.controller.spec.ts`, `app.e2e-spec.ts`) | Configured, scaffold tests only |
| `apps/website` | None | — | 0 | No test runner (Biome lint only) |
| `apps/mobile` | `jest-expo` (dependency only) | No jest config | 0 | Not wired up |

Nx is wired for Jest via the `@nx/jest` plugin in `nx.json` and the `@nx/jest` dev dependency, but no `jest.config.*` files or `project.json` test targets exist.

## Test Framework

**Runner:**
- Jest `^30.0.0` (`apps/api/package.json` devDependencies; root also has `jest ^30.0.2`)
- `ts-jest` `^29.2.5` for TypeScript transformation
- `@nestjs/testing` `^11.0.1` for the Nest `Test.createTestingModule` harness
- `supertest` `^7.0.0` + `@types/supertest` for e2e HTTP assertions

**Configuration (`apps/api/package.json` `jest` key):**
```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": "src",
  "testRegex": ".*\\.spec\\.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" },
  "collectCoverageFrom": ["**/*.(t|j)s"],
  "coverageDirectory": "../coverage",
  "testEnvironment": "node"
}
```

**E2E configuration (`apps/api/test/jest-e2e.json`):**
```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": ".e2e-spec.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" }
}
```

**Assertion Library:**
- Jest built-in `expect` matchers (`.toBe`, `.expect(200)`, `.expect('Hello World!')`)

**Run Commands (from `apps/api` or root):**
```bash
pnpm test:api          # nx test @skillgap/api  → jest
pnpm test:website      # nx test @skillgap/web  → NO TEST TARGET (will fail)
nx test @skillgap/api  # run API unit tests for the project
```
```bash
# Inside apps/api:
pnpm test             # jest
pnpm test:watch       # jest --watch
pnpm test:cov         # jest --coverage
pnpm test:e2e         # jest --config ./test/jest-e2e.json
pnpm test:debug       # node --inspect-brk ... jest --runInBand
```

## Test File Organization

**Location:**
- Unit tests are **co-located** with source using the `*.spec.ts` suffix: `apps/api/src/app.controller.spec.ts` sits next to `apps/api/src/app.controller.ts`
- E2E tests live in a separate `apps/api/test/` directory: `apps/api/test/app.e2e-spec.ts`

**Naming:**
- Unit: `<name>.spec.ts`
- E2E: `<name>.e2e-spec.ts`

**Structure:**
```
apps/api/
├── src/
│   ├── app.controller.ts
│   └── app.controller.spec.ts        # co-located unit test
└── test/
    ├── app.e2e-spec.ts               # e2e test
    └── jest-e2e.json                 # e2e jest config
```

**Coverage directory:** `../coverage` relative to `apps/api/src` → i.e. `apps/api/coverage` (and `apps/api/../coverage` when run from root target resolution). No coverage output is committed.

## Test Structure

**Suite Organization (unit test — `apps/api/src/app.controller.spec.ts`):**
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
```

**E2E Organization (`apps/api/test/app.e2e-spec.ts`):**
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });
});
```

**Patterns to follow:**
- Build a `TestingModule` in `beforeEach` (not `beforeAll`) and retrieve instances with `app.get<T>(Token)`.
- Nest a `describe` block inside the outer `describe` for the method/area under test (`describe('root', ...)`).
- Test names start with `should ...` and describe behavior.
- For e2e, import the root `AppModule` and use `app.getHttpServer()` with supertest; the e2e test relies on the global prefix/versioning from `apps/api/src/main.ts` **not** being applied (it creates the app directly), so it hits `/` not `/api/v1/`.
- No `afterEach`/teardown is used — e2e tests should add `await app.close()` when building on this pattern to avoid open handles.

## Mocking

**Framework:** Jest built-ins (`jest.fn()`, `jest.mock()`, `jest.spyOn()`). `@nestjs/testing` provides `Test.createTestingModule` with `.overrideProvider(...)` for DI substitution.

**Current state:** No mocking is present anywhere in the codebase — the only two test files test real (trivial) implementations.

**What to Mock:**
- `PrismaService` — the codebase injects `PrismaService` (`apps/api/src/prisma/prisma.module.ts`) into nearly every service. Mock it with `overrideProvider(PrismaService).useValue({...})` rather than hitting a real database.
- External side-effect services: `MailService` (`apps/api/src/modules/mail/mail.service.ts`), `MediaService` (Cloudinary), `NotificationsService` (Expo push), Redis/cache (`CACHE_MANAGER`), and BullMQ queues.
- Guards are global (`APP_GUARD` in `apps/api/src/app.module.ts`) — override `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `ThrottlerGuard` when unit-testing controllers, or test services directly.

**What NOT to Mock:**
- Pure DTO validation and utility functions (`apps/api/src/common/utils/paginator.ts`, `apps/api/src/common/utils/currency.ts`) — test them directly with real input.

**Example pattern to adopt (not yet in the repo):**
```typescript
const module = await Test.createTestingModule({
  providers: [
    CategoriesService,
    { provide: PrismaService, useValue: { category: { findMany: jest.fn(), count: jest.fn() } } },
    { provide: MediaService, useValue: { upload: jest.fn() } },
    { provide: AuditService, useValue: { log: jest.fn() } },
    { provide: CACHE_MANAGER, useValue: { get: jest.fn(), set: jest.fn(), reset: jest.fn() } },
  ],
}).compile();
```

## Fixtures and Factories

**Test Data:**
- No fixture or factory files exist. The boilerplate tests use no data.
- For new tests, create inline factory helpers or a `test/factories/` directory under `apps/api/test/`. Prisma seed data lives in `apps/api/prisma/seed.ts` (run with `tsx prisma/seed.ts` via the `prisma.seed` config) but is not imported by tests.

**Location:**
- Not applicable — no fixtures currently.

## Coverage

**Requirements:** None enforced. No coverage thresholds are configured (no `coverageThreshold` in the Jest config or CI).

**Configuration:**
- `collectCoverageFrom: ["**/*.(t|j)s"]` — collects from all API source (this broad glob includes non-source files; narrow it if coverage is enforced).
- `coverageDirectory: "../coverage"`

**View Coverage:**
```bash
cd apps/api && pnpm test:cov     # jest --coverage
```

## Test Types

**Unit Tests:**
- Scope: single class in isolation via `Test.createTestingModule`. Only the scaffold `AppController` test exists.
- Location: co-located `*.spec.ts`.

**Integration Tests:**
- Scope: not present. The closest entity is the e2e test, which boots the full `AppModule`.

**E2E Tests:**
- Framework: Jest + supertest via `apps/api/test/jest-e2e.json`.
- Scope: full Nest application bootstrapped from `AppModule` and exercised over HTTP. Only the scaffold test exists.

**Frontend / Mobile:**
- Website: **no tests**. There is no Jest/Vitest config, no test script target, and no `*.test.*`/`*.spec.*` files. The root `test:website` script (`nx test @skillgap/web`) has no corresponding Nx test target and will fail.
- Mobile: `jest-expo ^54.0.1` is listed in `apps/mobile/package.json` devDependencies, but there is no Jest config, no `test` script, and no test files. Testing is not wired up.

## CI / Automation

- `.github/workflows/ci.yml` runs install + Nx affected setup, but the lint/test/build step is **commented out**:
  ```yaml
  # - name: Lint and Test (Affected)
  #   run: npx nx affected -t lint test build
  ```
  The active jobs only build and push Docker images.
- `.husky/pre-commit` is a placeholder — the `pnpm nx affected -t lint` line is commented out, so tests/lint do not run on commit.
- `.husky/commit-msg` runs commitlint (commit messages only).
- Website `lint-staged` runs `biome check --write` on staged JS/TS files (lint/format, not tests).

## Test Coverage Gaps

**Entire API business logic:**
- What's not tested: All services (contests, payments, auth, users, categories, disputes, earnings, rewards, etc.), guards, interceptors, pipes, DTO validation, and pagination utilities.
- Files: `apps/api/src/modules/**/*.service.ts`, `apps/api/src/common/**`, `apps/api/src/modules/*/guards/*`
- Risk: High — critical payment/withdrawal logic (`apps/api/src/modules/payments/payments.service.ts`) and contest lifecycle (`apps/api/src/modules/contests/contests.service.ts`, 1566 lines) have no regression protection.
- Priority: High

**Authentication & authorization:**
- What's not tested: JWT strategy/guard, refresh flow, permissions/roles guards, maintenance interceptor.
- Files: `apps/api/src/modules/auth/**`, `apps/api/src/modules/permissions/guards/permissions.guard.ts`, `apps/api/src/modules/roles/guards/roles.guard.ts`, `apps/api/src/common/interceptors/maintenance.interceptor.ts`
- Risk: High — auth bypass or permission regression would go undetected.
- Priority: High

**Website:**
- What's not tested: All React components, hooks, query hooks, auth context, axios client error/refresh logic, zod schemas.
- Files: `apps/website/src/**`
- Risk: Medium-High — token refresh queue logic (`apps/website/src/lib/api/client.ts`) and form validation are untested.
- Priority: Medium

**Mobile:**
- What's not tested: Entire app.
- Files: `apps/mobile/**`
- Risk: Medium.
- Priority: Low (until a runner is configured)

## Recommendations for New Tests

1. Add a `test` target so root scripts work: configure `jest.config.ts` per project or a `project.json` with an `@nx/jest:jest` target for `@skillgap/api` (and eventually `@skillgap/web`), rather than relying only on the in-package `jest` block.
2. Follow the co-located `*.spec.ts` unit pattern and `test/*.e2e-spec.ts` e2e pattern already established in `apps/api`.
3. Unit-test services by mocking `PrismaService` and side-effect dependencies with `overrideProvider`.
4. Add `await app.close()` in e2e `afterEach` hooks.
5. Enable the commented-out CI test step (`.github/workflows/ci.yml`) and the Husky pre-commit lint once tests/lint are stable.
6. When adding website tests, wire up a runner (Jest via `@nx/jest` is already in the root devDependencies) and mirror the `@/` import alias handling.

---

*Testing analysis: 2026-09-29*
