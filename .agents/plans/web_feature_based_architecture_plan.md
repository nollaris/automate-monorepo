# Web Feature-Based Architecture Refactoring Plan

## Implementation Goals

Refactor `apps/web/` from route-colocated `_components/` and `_lib/` directories into a clean feature-based architecture under `apps/web/features/`, `apps/web/components/{ui,layout,shared}/`, `apps/web/providers/`, `apps/web/hooks/`, and `apps/web/config/`, keeping `apps/web/app/` strictly as the Next.js App Router routing layer.

- Modify source code only inside `apps/web/`.
- Do not modify `apps/api/`, `packages/*`, root workspace configuration, or Docker files.
- Do not create a `src/` directory.
- Preserve all existing behavior, Client/Server component boundaries, routing, authentication, and API integration.

## Affected Files and Components

- **Providers (`apps/web/providers/`)**: `auth-provider.tsx`, `app-providers.tsx`, `index.ts`
- **Global Hooks (`apps/web/hooks/`)**: `use-debounced-value.ts`, `index.ts`
- **Config (`apps/web/config/`)**: `navigation.ts`
- **Components (`apps/web/components/`)**:
  - `ui/`: `app-dialog.tsx`, `form-field.tsx`, `loading-button.tsx`, `status-toast.tsx`, `index.ts`
  - `shared/`: `global-loading-bar.tsx`, `scope-badges.tsx`, `index.ts`
  - `layout/`: `app-shell.tsx`, `app-sidebar.tsx`, `nav-main.tsx`, `nav-user.tsx`, `site-header.tsx`, `team-switcher.tsx`, `theme-toggle.tsx`, `index.ts`
- **Features (`apps/web/features/`)**:
  - `auth/`: `components/{login-form,change-password-form,force-change-password-modal}.tsx`, `schemas/auth.ts`, `index.ts`
  - `dashboard/`: `components/{dashboard,columns,entitlement-matrix,intake-velocity-chart,operations-rail,queue-hero,recent-requests-table}.tsx`, `index.ts`
  - `requests/`: `components/{requests-queue,requests-table,columns,request-detail,audit-trail-card,upload-modal,status-confirm-modal}.tsx`, `utils/{adscript,username}.ts`, `types/index.ts`, `index.ts`
  - `logs/`: `components/{logs-data-table,logs-header,columns,log-detail}.tsx`, `index.ts`
  - `sync/`: `components/{portal-sync,sync-detail,sync-history-table,sync-stage-stepper,auto-sync-card,columns}.tsx`, `schemas/sync.ts`, `utils/sanitize-log.ts`, `index.ts`
  - `users/`: `components/{users-management,create-user,edit-user,reset-password-modal,columns}.tsx`, `schemas/user.ts`, `index.ts`
  - `settings/`: `components/{settings-content,log-retention-card}.tsx`, `index.ts`
- **App Router (`apps/web/app/`)**: Update `layout.tsx`, `(app)/layout.tsx`, and all `page.tsx` files to import from `@/providers`, `@/components/layout`, and `@/features/*`; remove `_components/` and `_lib/` directories.
- **Cleanup**: Delete unused `apps/web/lib/utils.ts` and empty directories.

## Concrete Implementation Steps

1. Create target directories under `apps/web/` and move existing files using `git mv` to preserve history.
2. Create `apps/web/config/navigation.ts` with `APP_NAME` and `getSectionTitle()`.
3. Extract `RequestScopeFilter` and `RequestSortOption` into `apps/web/features/requests/types/index.ts` to eliminate circular type imports between `requests-queue.tsx` and `requests-table.tsx`.
4. Create `index.ts` barrel files for `providers/`, `hooks/`, `components/ui/`, `components/shared/`, `components/layout/`, and each feature under `features/`.
5. Update all internal and external import paths across `apps/web/`, keeping `"use client"` boundaries and Server Component pages intact.
6. Remove unused `apps/web/lib/utils.ts` and empty legacy directories (`_components`, `_lib`, `lib/schemas`).

## Verification Approach

- Confirm no `_components` or `_lib` directories remain in `apps/web/app/` and no stale legacy import paths remain.
- Run `pnpm --filter @repo/web check-types`.
- Run `pnpm --filter @repo/web lint`.
- Run `pnpm --filter @repo/web format:check` (and `format` if needed).
- Run `pnpm --filter @repo/web build` to verify Next.js production build and route generation.
- Check `git status -sb` to confirm changes are strictly confined to `apps/web/` and `.agents/plans/web_feature_based_architecture_plan.md`.
