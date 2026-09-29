# Coding Conventions

**Analysis Date:** 2026-09-29

## Scope

Nx monorepo (`skillgap`, pnpm workspace) with three applications that each keep their own linting/formatting conventions:

- `apps/api` — NestJS REST API (ESLint + Prettier)
- `apps/website` — Next.js admin dashboard (Biome)
- `apps/mobile` — Expo / React Native app (eslint-config-expo)

Shared code lives in `libs/shared/interfaces` and `libs/api/data-access`. There is **no single repo-wide formatter config** — match the conventions of the app you edit.

## Naming Patterns

**Files (API — `apps/api/src`):**
- kebab-case with a role suffix: `create-category.dto.ts`, `categories.controller.ts`, `categories.service.ts`, `permissions.guard.ts`, `maintenance.interceptor.ts`, `file-validation.pipe.ts`, `public.decorator.ts`
- Module folders are kebab-case and plural: `modules/categories/`, `modules/admin-invites/`, `modules/system-settings/`
- Sub-role folders: `dto/`, `guards/`, `strategies/`, `entities/`, `types/`, `interceptors/`, `pipes/`, `validators/`
- Barrel files named `index.ts` re-export groups (e.g. `apps/api/src/modules/auth/guards/index.ts`, `apps/api/src/modules/auth/dto/index.ts`)

**Files (Website — `apps/website/src`):**
- Components: kebab-case (`login-form.tsx`, `data-table.tsx`, `permission-gate.tsx`)
- Hooks: kebab-case with `use-` prefix (`use-categories.ts`, `use-debounce.ts`, `use-socket.ts`)
- Route folders: Next.js App Router conventions, with route groups `(main)`, `(external)`, dynamic `[...not-found]`, and route-private component folders prefixed with underscore: `_components/`
- shadcn/ui primitives live in `src/components/ui/*` and are multi-word kebab-case (`alert-dialog.tsx`, `input-otp.tsx`, `toggle-group.tsx`)

**Files (Mobile — `apps/mobile`):**
- Mixed convention. Hooks use PascalCase for component-like providers/hooks: `useAppContext.tsx`, `useSocket.ts`, `useColorScheme.ts`; services use camelCase: `authSession.ts`, `queryClient.ts`, `maintenanceStore.ts`
- Note the misspelled directory `apps/mobile/utitlity/` (should be `utility`) — do not copy this spelling for new folders.

**Classes / Types (API):**
- PascalCase classes with role suffix: `CategoriesService`, `CategoriesController`, `CreateCategoryDto`, `PermissionsGuard`, `TransformInterceptor`, `FileValidationPipe`
- Enums re-exported from Prisma generated client (`CategoryMode`, `Prisma`, `Category` from `@skillgap/prisma`)
- Response/entity types are interfaces or DTO classes: `PaginatedCategories`, `CategoryStats`, `CategoryTreeNode` (`apps/api/src/modules/categories/categories.service.ts`)

**Functions / Methods:**
- camelCase verbs: `findAll`, `findOne`, `getTrending`, `getStats`, `batchUpdateImages`, `invalidateCache`, `buildPaginationResponse`
- Website hooks return the react-query result directly and are prefixed `use`, exported as arrow consts: `export const useCategories = (...) => useQuery(...)` (`apps/website/src/hooks/api/queries/use-categories.ts`)

**Variables / Properties:**
- camelCase. API DTO request fields are camelCase (`parentId`, `isTeamBased`); Prisma-backed response fields sometimes mirror DB camelCase (`deletedAt`, `createdAt`).

**Constants:**
- SCREAMING_SNAKE_CASE for module-level constants: `IS_PUBLIC_KEY`, `API_BASE_URL`, `PROTECTED_ROUTE_PREFIXES`, `API_ENDPOINTS`, `PREFERENCE_DEFAULTS`

## Code Style

**API (`apps/api`):**
- Tooling: ESLint flat config `apps/api/eslint.config.mjs` + Prettier `apps/api/.prettierrc`
- Prettier settings: `singleQuote: true`, `trailingComma: "all"` (2-space indent is the implicit default)
- ESLint: `@eslint/js` recommended + `typescript-eslint` `recommendedTypeChecked` + `eslint-plugin-prettier/recommended`
  - `@typescript-eslint/no-explicit-any: off`
  - `@typescript-eslint/no-floating-promises: warn`
  - `@typescript-eslint/no-unsafe-argument: warn`
- `sourceType: commonjs`, globals include `node` and `jest`
- Run: `pnpm lint:api` / `nx lint @skillgap/api` (`eslint "{src,apps,libs,test}/**/*.ts" --fix`)

**Website (`apps/website`):**
- Tooling: Biome 2.3.8, config `apps/website/biome.json`
- Formatter: 2-space indent, LF, line width 120, bracket spacing on, JSX `jsxQuoteStyle: double`
- JS: `quoteStyle: "double"`, `semicolons: "always"`, `trailingCommas: "all"`, `arrowParentheses: "always"`
- Import organization is **enforced via Biome assist** (`organizeImports` groups: `react`, `next/**`, packages, aliases, paths, each separated by a blank line)
- `src/components/ui` is excluded from Biome (`"!src/components/ui"`) — do not reformat shadcn primitives
- Notable rules: `noCommonJs: error`, `useAsConstAssertion: error`, `useSelfClosingElements: error`, `noParameterAssign: error`, `noInferrableTypes: error`, `noUselessElse: error`, `useSortedClasses: on` (Tailwind class sorting), `noImgElement: warn`
- Run: `pnpm --filter @skillgap/web check` / `biome check`, fix with `check:fix` (`biome check --write`)

**Mobile (`apps/mobile`):**
- Tooling: `apps/mobile/eslint.config.js` extending `eslint-config-expo/flat`, ignores `dist/*`
- Run: `pnpm --filter @skillgap/mobile lint` (`expo lint`)

## Import Organization

**API:**
- No enforced ordering. Imports are grouped manually: NestJS core → third-party → local.
- Two path styles are mixed in the same codebase:
  - Relative imports for same-module files (`import { CategoriesService } from './categories.service'`)
  - Absolute `src/`-rooted imports for cross-module files (`import { PrismaService } from 'src/prisma/prisma.service'`, `import { Public } from 'src/common/decorators/public.decorator'`)
- Aliases (from `apps/api/tsconfig.json`):
  - `@skillgap/prisma` → `src/generated/client` (Prisma generated client)
  - `@skillgap/interfaces` → `src/common/interfaces/paginated-result.interface.ts`
  - `src/*` → `src/*`
- **Prefer relative `./` for same-folder files and `src/...` for cross-module imports** to match existing code.

**Website:**
- Biome auto-sorts imports. Order: `react` → `next/**` → npm packages → `@/…` aliases → relative paths, blank line between groups.
- Path alias `@/*` → `src/*` (`apps/website/tsconfig.json`). All cross-directory imports use `@/`:
  - `import apiClient from '@/lib/api/client'`
  - `import { API_ENDPOINTS } from '@/lib/api/endpoints'`
  - `import { queryKeys } from '../keys'` (relative only within the same hook group)

**Cross-lib:**
- Base aliases in `tsconfig.base.json`: `@skillgap/interfaces`, `@skillgap/api-data-access`, `@skillgap/prisma`. Note `apps/api/tsconfig.json` overrides `@skillgap/interfaces` to the local `src/common/interfaces` copy.

## TypeScript

- Strict mode is on for the website (`apps/website/tsconfig.json` → `strict: true`).
- API base config (`tsconfig.base.json`) sets `experimentalDecorators` + `emitDecoratorMetadata` (required for NestJS decorators) and targets `es2015`; the API app overrides to `ES2021`/`commonjs`.
- `any` is used pragmatically (ESLint rule disabled in API). Examples: `@Req() req: any` in `apps/api/src/modules/categories/categories.controller.ts`, `error: any` in website mutation `onError` callbacks.
- Prefer explicit return types on public API methods: `async findAll(query: QueryCategoryDto): Promise<PaginatedCategories>` (`apps/api/src/modules/categories/categories.service.ts`).

## NestJS Conventions (API)

**Module structure:** One folder per domain under `apps/api/src/modules/<domain>/` with `<domain>.module.ts`, `.controller.ts`, `.service.ts`, plus `dto/` and (where relevant) `guards/`, `entities/`, `types/`. Register new modules in `apps/api/src/app.module.ts` imports array.

**Controllers are thin:** They declare routing + Swagger metadata + guards/decorators, then delegate one line to the service. Example `apps/api/src/modules/categories/categories.controller.ts`:
```ts
@Post()
@Permissions('manage categories')
@Throttle({ default: { limit: 5, ttl: 60000 } })
@UseInterceptors(FileInterceptor('image'))
@UsePipes(new ValidationPipe({ whitelist: true }))
@ApiOperation({ summary: 'Create a new category with an optional image' })
async create(...): Promise<CategoryResponseDto> {
  return this.categoriesService.create(createCategoryDto, req.user.sub, file);
}
```

**Services hold business logic and construct Prisma queries** (`apps/api/src/modules/categories/categories.service.ts`, `apps/api/src/modules/contests/contests.service.ts`). Services throw Nest HTTP exceptions.

**Decorator conventions:**
- `@Public()` marks a route exempt from the global `JwtAuthGuard` (`apps/api/src/common/decorators/public.decorator.ts`)
- `@Permissions('manage categories')` and `@Roles(...)` gate access; enforced by guards registered globally in `apps/api/src/app.module.ts`
- `@ResponseMessage('...')` sets the success message via the transform interceptor
- `@ApiTags`, `@ApiOperation`, `@ApiResponse`, `@ApiBearerAuth`, `@ApiBody`, `@ApiConsumes` from `@nestjs/swagger` — controllers are documented consistently
- `@Throttle({ default: { limit, ttl } })` on mutating/expensive routes

**Global pipeline (`apps/api/src/main.ts`):**
- Global prefix `api`, URI versioning with default version `1` (so routes resolve as `/api/v1/...`)
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`
- Global interceptors: `ClassSerializerInterceptor` and `TransformInterceptor`

**DTOs (`apps/api/src/modules/*/dto/*.dto.ts`):**
- class-validator decorators on every field: `@IsString()`, `@IsOptional()`, `@IsUUID()`, `@IsEnum(...)`, `@IsInt()`, `@Min(1)`, `@IsBoolean()`
- `@ApiProperty({ example, required })` for Swagger docs
- `@Type(() => Number)` from `class-transformer` for query params, or `@Transform(({ value }) => value === 'true' || value === true)` for multipart booleans (`apps/api/src/modules/categories/dto/create-category.dto.ts`)
- Optional fields use `?` and `@IsOptional()` together
- Barrel exports in `dto/index.ts` where a module has many DTOs

**Standard response envelope:** `TransformInterceptor` (`apps/api/src/common/interceptors/transform.interceptor.ts`) wraps every response as:
```ts
{ success: true, message: string, data: T }
```
Controllers return raw data; the interceptor shapes the envelope. Do not manually add `success`/`message` unless intentionally overriding.

**Pagination:** Use `PaginatedResult<T>` from `@skillgap/interfaces` (or local `apps/api/src/common/interfaces/paginated-result.interface.ts`) and the `paginate()` helper in `apps/api/src/common/utils/paginator.ts`. Query DTOs extend the shared `PaginationDto` (`apps/api/src/common/dto/pagination.dto.ts`) which has `page` (default 1) and `perPage` (default 10). Note: some categories endpoints use `limit` instead — follow the DTO for the module you are editing.

## Website Conventions (Next.js)

**Data fetching:** All API calls go through the shared axios instance `apps/website/src/lib/api/client.ts` (default export `apiClient`), and endpoint paths come from `API_ENDPOINTS` in `apps/website/src/lib/api/endpoints.ts` — never hardcode URLs.

**React Query:** One file per resource under `apps/website/src/hooks/api/queries/`. Query keys are centralized in `apps/website/src/hooks/api/keys.ts` (`queryKeys.<resource>.<key>`), always with `as const`. Mutations call `queryClient.invalidateQueries({ queryKey: ... })` on success and surface errors with the `sonner` `toast`.
```ts
export const useCategories = (filters?: CategoryFilters) =>
  useQuery({
    queryKey: queryKeys.categories.list(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedCategories>>(API_ENDPOINTS.CATEGORIES.LIST, { params: filters });
      return response.data.data!;
    },
  });
```

**Client components:** Files using hooks/interactivity start with `"use client";` (double quotes, semicolon) as the first line (`apps/website/src/lib/api/client.ts`, `apps/website/src/hooks/api/queries/use-categories.ts`).

**State:** Zustand. Vanilla stores are created with `createStore` and wrapped in providers under `apps/website/src/stores/<domain>/` (e.g. `apps/website/src/stores/preferences/preferences-store.ts` + `preferences-provider.tsx`).

**Forms:** `react-hook-form` + `zod` via `@hookform/resolvers/zod` + shadcn `Form*` primitives. Schemas are `z.object({...})` with explicit `message` strings; types are inferred with `z.infer<typeof FormSchema>` (`apps/website/src/app/(main)/auth/_components/login-form.tsx`).

**Tables:** TanStack Table, with page-local `_components/<name>-columns.tsx` and `<name>-schema.ts` files (zod row schemas) — e.g. `apps/website/src/app/(main)/dashboard/players/_components/players-schema.ts`.

**Styling:** Tailwind CSS v4, class merging via `cn()` in `apps/website/src/lib/utils.ts` (`twMerge(clsx(...))`). Biome's `useSortedClasses` enforces ordering. UI primitives are shadcn/ui and must not be manually edited/reformatted (`src/components/ui` excluded from Biome).

## Error Handling

**API:**
- Throw semantic Nest exceptions: `NotFoundException`, `BadRequestException`, `ConflictException`, `ServiceUnavailableException` (`apps/api/src/modules/categories/categories.service.ts`, `apps/api/src/common/interceptors/maintenance.interceptor.ts`, `apps/api/src/common/pipes/file-validation.pipe.ts`)
- No global HTTP exception filter is registered — Nest's default filter produces the error response. WebSocket errors are handled by `apps/api/src/modules/events/filters/ws-exception.filter.ts`.
- In `catch` blocks around side effects (logging, notifications, cache), errors are logged and swallowed so the main operation succeeds: `console.error('Categories cache invalidation failed:', error)`.

**Website:**
- Axios response interceptor in `apps/website/src/lib/api/client.ts` handles 401 token refresh (with a request queue) and 403 suspended/removed account redirects.
- User-facing errors go through `toast.error(error.response?.data?.message || 'Failed to ...')` in mutation `onError` callbacks.
- React error boundaries for auth: `apps/website/src/components/auth/auth-error-boundary.tsx`; route-level `apps/website/src/app/global-error.tsx` and `error.tsx` conventions.

**Mobile:**
- Centralized logger in `apps/mobile/services/logger.ts`; toast helper in `apps/mobile/services/toast.ts`; validation in `apps/mobile/services/formValidation.ts`.

## Logging

**Inconsistent — two patterns coexist:**
- NestJS `Logger` (preferred), instantiated as a private field named `logger`:
  ```ts
  private readonly logger = new Logger(PaymentsService.name);
  ```
  Used in `apps/api/src/modules/payments/payments.service.ts`, `apps/api/src/modules/events/events.gateway.ts`, `apps/api/src/modules/events/guards/ws-jwt.guard.ts`, `apps/api/src/modules/contests/services/voting-scheduler.service.ts`.
- Raw `console.log` / `console.error` is common in services (`apps/api/src/modules/mail/mail.service.ts`, `apps/api/src/modules/categories/categories.service.ts`, `apps/api/src/modules/queue/processors/email.processor.ts`).
- `apps/api/src/modules/payments/payments.service.ts` contains emoji debug logs (e.g. `console.log("🚀 ~ ...")`) — new code should use the `Logger` and avoid emoji/debug prints.

**Guideline:** Use `Logger` for new API code; reserve `console.error` for best-effort catch blocks.

## Comments

- **JSDoc block comments** document controller endpoints and service methods. Controllers often include an HTTP-route summary:
  ```ts
  /**
   * GET /categories/trending
   * Returns top 10 trending categories based on active contests
   */
  ```
  (`apps/api/src/modules/categories/categories.controller.ts`)
- Service classes/interfaces have JSDoc one-liners (`/** Result of a paginated category query */`).
- **Section banners** group related exports in website hooks: `// ============ QUERIES ============` and `// ============ MUTATIONS ============` (`apps/website/src/hooks/api/queries/use-categories.ts`).
- Inline `//` comments explain non-obvious intent (e.g. interceptor ordering notes in `apps/api/src/main.ts`).

## Function Design

- **API:** class methods with explicit parameter and return types; dependency injection via constructor. Constructor params use `private readonly`:
  ```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}
  ```
- **Website:** arrow-function exports for hooks (`export const useX = (...) => {...}`); function declarations for utilities (`export function cn(...)`, `export function formatCurrency(...)` in `apps/website/src/lib/utils.ts`).
- Parameters use inline object types for multi-field inputs (e.g. `{ data, image }: { data: CreateCategoryInput; image?: File }`).

## Module Design

- **Exports:** API modules export their `@Module`-decorated class; services/guards/pipes are `@Injectable()`. Website hooks export named functions/consts; UI components use named exports (`export function LoginForm()`). `apiClient` has both a named and default export.
- **Barrel files:** used inside API modules (`dto/index.ts`, `guards/index.ts`, `types/index.ts`). Website generally imports directly from the file (no barrels). `libs/shared/interfaces/src/index.ts` and `libs/api/data-access/src/index.ts` are lib entry points — note the latter is currently empty (0 lines).

## Git / Commit Conventions

- **Conventional Commits** enforced by commitlint: `apps/... ` config in `commitlint.config.js` extends `@commitlint/config-conventional`. Husky `commit-msg` hook runs `npx --no -- commitlint --edit $1` (`.husky/commit-msg`). Use `feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, etc.
- **Husky `pre-commit`** (`.husky/pre-commit`) is a placeholder — the lint command is commented out, so no pre-commit lint runs currently.
- Website `package.json` declares `lint-staged`: `*.{js,ts,jsx,tsx}` → `biome check --write --no-errors-on-unmatched`.
- Default branch is `master` (`nx.json` `defaultBase`); CI targets `main`/`develop` (`.github/workflows/ci.yml`).

## Where to Add New Code

- **New API domain:** create `apps/api/src/modules/<domain>/` with `module/controller/service` + `dto/`, then register in `apps/api/src/app.module.ts`. Document endpoints with Swagger decorators; gate with `@Permissions`/`@Roles`; set rate limits with `@Throttle`.
- **New web resource:** add endpoint paths to `apps/website/src/lib/api/endpoints.ts`, query keys to `apps/website/src/hooks/api/keys.ts`, and a hook file in `apps/website/src/hooks/api/queries/`.
- **New web page/section:** create under `apps/website/src/app/(main)/dashboard/<section>/` with a page-local `_components/` folder.
- **Shared types:** prefer `libs/shared/interfaces/src/index.ts`; cross-app API types live in `apps/website/src/types/*.ts`.

---

*Convention analysis: 2026-09-29*
