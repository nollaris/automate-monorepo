# Global Loading, Suspense & Skeleton UI Architecture Plan

## Implementation Goals

Refactor loading UI across `apps/web/` to follow Next.js 16 App Router and React Suspense standards:

- Maintain a single global route loading fallback at `apps/web/app/loading.tsx`.
- Remove all 12 nested `loading.tsx` files and the redundant `GlobalLoadingBar` system.
- Standardize feature-specific skeleton components inside `features/*/components/` and `components/layout/app-shell-skeleton.tsx`, reusing `@repo/ui/components/skeleton`.
- Wrap all App Router `page.tsx` views in `<Suspense fallback={...}>` with matching skeletons while keeping `page.tsx` and `loading.tsx` as Server Components.
- Preserve existing mutation, form submission, button action, and background operation loading states (`isPending`, `Spinner`, `LoadingButton`) and all error boundaries.

## Affected Files and Components

- **Deleted**: 12 nested `loading.tsx` files under `apps/web/app/(app)/` and `apps/web/components/shared/global-loading-bar.tsx`.
- **Created**:
  - `apps/web/app/loading.tsx`
  - `apps/web/components/layout/app-shell-skeleton.tsx`
  - `apps/web/features/auth/components/login-skeleton.tsx`
  - `apps/web/features/dashboard/components/dashboard-skeleton.tsx`
  - `apps/web/features/requests/components/requests-skeleton.tsx`
  - `apps/web/features/logs/components/logs-skeleton.tsx`
  - `apps/web/features/sync/components/sync-skeleton.tsx`
  - `apps/web/features/users/components/users-skeleton.tsx`
  - `apps/web/features/settings/components/settings-skeleton.tsx`
- **Modified**:
  - `apps/web/components/shared/index.ts` and `apps/web/providers/app-providers.tsx` (remove `GlobalLoadingBar`)
  - `apps/web/components/layout/app-shell.tsx` and `apps/web/components/layout/index.ts`
  - Feature barrels (`features/*/index.ts`) and components (`dashboard.tsx`, `request-detail.tsx`, `log-detail.tsx`, `sync-detail.tsx`, `edit-user.tsx`)
  - All 14 `app/**/page.tsx` routes

## Verification Approach

- Verify `apps/web/app/loading.tsx` is the only `loading.*` file in `apps/web/app/`.
- Verify zero references to `GlobalLoadingBar` remain in `apps/web/`.
- Run `pnpm --filter @repo/web check-types`, `pnpm --filter @repo/web lint`, and `pnpm --filter @repo/web build`.
