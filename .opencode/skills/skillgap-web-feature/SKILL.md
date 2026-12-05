---
name: skillgap-web-feature
description: Use when adding a new dashboard resource, page, query hook, or API integration to the Skillgap Next.js admin app (apps/website). Covers the API_ENDPOINTS and queryKeys registries, axios client usage, TanStack Query hooks, page/_components layout, Biome rules, and the do-not-touch shadcn/ui folder.
---

# Skillgap — Next.js dashboard feature recipe

App: `apps/website` (Next.js 16 App Router, React 19, TypeScript strict, TanStack Query 5, Zustand, shadcn/ui, Biome).

## Never do

- Do **not** edit or reformat anything under `apps/website/src/components/ui/**`. Biome excludes it and it must stay generated-verbatim.
- Do **not** hardcode API URLs. Use `API_ENDPOINTS`.
- Do **not** write literal query-key arrays. Use `queryKeys`.
- Do **not** fetch directly in components — use a hook under `hooks/api/queries/`.

## The four-step recipe

### 1. Endpoint — `apps/website/src/lib/api/endpoints.ts`

Add paths to the `API_ENDPOINTS` registry:

```ts
export const API_ENDPOINTS = {
  // ...
  CATEGORIES: {
    LIST: '/categories',
    DETAIL: (id: string) => `/categories/${id}`,
  },
} as const;
```

### 2. Query keys — `apps/website/src/hooks/api/keys.ts`

Add to the `queryKeys` registry with `as const`:

```ts
categories: {
  all: ['categories'] as const,
  list: (filters?: CategoryFilters) => ['categories', 'list', filters] as const,
  detail: (id: string) => ['categories', 'detail', id] as const,
},
```

### 3. Hook — `apps/website/src/hooks/api/queries/use-<resource>.ts`

`"use client"` when the file uses hooks; queries and mutations sectioned with banners.

```ts
'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';

// ============ QUERIES ============
export const useCategories = (filters?: CategoryFilters) =>
  useQuery({
    queryKey: queryKeys.categories.list(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedCategories>>(
        API_ENDPOINTS.CATEGORIES.LIST,
        { params: filters },
      );
      return response.data.data!;
    },
  });

// ============ MUTATIONS ============
export const useCreateCategory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCategoryInput) =>
      apiClient.post(API_ENDPOINTS.CATEGORIES.LIST, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      toast.success('Category created');
    },
    onError: (error: any) =>
      toast.error(error.response?.data?.message || 'Failed to create category'),
  });
};
```

The shared axios instance (`apps/website/src/lib/api/client.ts`) injects the bearer token and handles 401 refresh-and-retry with a request queue. Do not create a second client.

### 4. Page + components — `apps/website/src/app/(main)/dashboard/<section>/`

```
dashboard/<section>/
  page.tsx
  _components/
    <section>-columns.tsx     # TanStack Table columns
    <section>-schema.ts       # zod row schema
```

- Route-private components live in `_components/` (underscore prefix).
- Forms: `react-hook-form` + `zod` via `@hookform/resolvers/zod` + shadcn `Form*` primitives; type via `z.infer<typeof Schema>`.
- Tables: TanStack Table with page-local columns/schema files.
- Styling: Tailwind v4, merge classes with `cn()` from `@/lib/utils`. Biome's `useSortedClasses` enforces class order.

## Conventions

- File names: kebab-case (`login-form.tsx`, `use-categories.ts`). Components named-exported.
- `"use client";` as the first line when using hooks/interactivity.
- Imports auto-sorted by Biome: `react` → `next/**` → packages → `@/…` → relative, blank line between groups.
- Alias `@/*` → `apps/website/src/*` for all cross-directory imports.
- Zustand: vanilla `createStore` wrapped in a provider under `stores/<domain>/`.
- Server-side route guard: `apps/website/src/middleware.ts` (cookie-based) plus the dashboard layout's JWT role check.

## Real-time invalidation

Socket handlers in `apps/website/src/providers/socket-provider.tsx` invalidate query caches. Use the `queryKeys` registry, not literal arrays, so keys cannot diverge.

## Checklist

- [ ] Endpoint added to `API_ENDPOINTS`
- [ ] Keys added to `queryKeys` (with `as const`)
- [ ] Hook added in `hooks/api/queries/`
- [ ] Page + `_components/` created under the correct dashboard section
- [ ] `"use client"` where needed; `@/` imports
- [ ] No edits under `src/components/ui`
- [ ] `pnpm lint:website` passes (`biome check`)
