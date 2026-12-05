---
name: skillgap-api-module
description: Use when adding or changing a NestJS feature module in apps/api (controllers, services, DTOs, module wiring, guards, pagination) for the Skillgap project. Covers the module folder layout, registration in app.module.ts, the response envelope, ValidationPipe DTO rules, and the guard/decorator conventions.
---

# Skillgap — NestJS API module recipe

Applies to `apps/api` (NestJS 11, ESLint + Prettier, `singleQuote`, `trailingComma: all`).

## Module layout

Create one folder per domain under `apps/api/src/modules/<domain>/`:

```
apps/api/src/modules/<domain>/
  <domain>.module.ts
  <domain>.controller.ts
  <domain>.service.ts
  dto/
    create-<domain>.dto.ts
    update-<domain>.dto.ts
    index.ts            # barrel when >2 DTOs
  guards/ strategies/ entities/ types/   # only if needed
```

Larger domains split into `controllers/` and `services/` subfolders (see `apps/api/src/modules/contests/`).

Folder names are kebab-case and plural. File names are kebab-case with a role suffix (`create-category.dto.ts`, `categories.controller.ts`, `permissions.guard.ts`).

## Register the module

Add the module class to the `imports` array in `apps/api/src/app.module.ts`. Do **not** create a second global module.

## Controller — thin

Controllers declare routing, Swagger metadata, and guards, then delegate one line to the service.

```ts
@ApiTags('<domain>')
@ApiBearerAuth()
@Controller({ path: '<domain>', version: '1' })
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Post()
  @Permissions('manage <domain>')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ResponseMessage('Created')
  @ApiOperation({ summary: 'Create a <domain>' })
  async create(@Body() dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    return this.categoriesService.create(dto);
  }
}
```

Rules:
- Return **raw data** — never wrap in `{ success, message, data }`. `TransformInterceptor` does it (`apps/api/src/common/interceptors/transform.interceptor.ts`).
- Use `@ResponseMessage('...')` to set the envelope message.
- Add `@Throttle({ default: { limit, ttl } })` to every mutating or expensive route.
- Gate with `@Permissions('...')` / `@Roles(...)`. `@Public()` only for genuinely public routes (register/login).
- Add `@ApiTags`, `@ApiOperation`, `@ApiResponse`, `@ApiBearerAuth`, `@ApiBody`/`@ApiConsumes` where relevant.

## DTOs

Every field gets `class-validator` decorators plus `@ApiProperty` for Swagger.

```ts
export class CreateCategoryDto {
  @ApiProperty({ example: 'Design' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty({ required: false, type: Boolean })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isTeamBased?: boolean;
}
```

- Query params: `@Type(() => Number)` from `class-transformer`, or extend the shared `PaginationDto` (`apps/api/src/common/dto/pagination.dto.ts`, fields `page` default 1, `perPage` default 10).
- The global `ValidationPipe` runs `whitelist: true, forbidNonWhitelisted: true, transform: true` (`apps/api/src/main.ts`). Unknown fields are rejected — keep DTOs in sync with clients.

## Services

Business logic + Prisma queries live here. Throwing is done with Nest HTTP exceptions.

```ts
@Injectable()
export class CategoriesService {
  private readonly logger = new Logger(CategoriesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryCategoryDto): Promise<PaginatedCategories> {
    const [data, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({ skip, take }),
      this.prisma.category.count({ where }),
    ]);
    return this.paginate(data, total, query);
  }
}
```

- Use `Logger` (`private readonly logger = new Logger(Service.name)`), **not** `console.log`. Never add emoji/debug prints.
- Throw `NotFoundException`, `BadRequestException`, `ConflictException`, `ServiceUnavailableException` as appropriate.
- Add an explicit return type on public methods.
- Best-effort side effects (cache invalidation, analytics) in `catch` blocks are logged and swallowed.

## Pagination

Use `PaginatedResult<T>` from `@skillgap/interfaces` (or the local copy at `apps/api/src/common/interfaces/paginated-result.interface.ts`) and the `paginate()` helper in `apps/api/src/common/utils/paginator.ts`.

Note: most modules use `perPage`; some legacy categories endpoints use `limit`. Follow the DTO of the module you are editing — do not "fix" it opportunistically.

## Imports

- Same folder: relative — `import { CategoriesService } from './categories.service'`.
- Cross-module: absolute `src/`-rooted — `import { PrismaService } from 'src/prisma/prisma.service'`.
- Prisma types/enums: `import { Prisma, Category } from '@skillgap/prisma'` (→ `src/generated/client`).
- Import order: NestJS core → third-party → local. Not auto-enforced on the API.

## Global behavior you inherit (do not re-register)

Registered in `apps/api/src/app.module.ts` / `apps/api/src/main.ts`:

- Global prefix `api`, URI versioning default `v1` → routes resolve as `/api/v1/...`.
- Global guards in order: `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard` → `ThrottlerGuard`.
- Global interceptors: `ClassSerializerInterceptor`, `TransformInterceptor`, `MaintenanceInterceptor`.
- Redis-backed global cache via `@Global()` `GlobalCacheModule`.

## Checklist

- [ ] Module folder + module/controller/service/DTOs created
- [ ] Registered in `apps/api/src/app.module.ts`
- [ ] Thin controller, business logic in service
- [ ] DTO validation + Swagger decorators on all fields
- [ ] Guards/permissions and `@Throttle` on mutating routes
- [ ] Returns raw data (envelope handled globally)
- [ ] `Logger` used, no `console.log`
- [ ] `pnpm lint:api` passes
