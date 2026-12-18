# Server-First Next.js 16 App Router Architecture Plan

## Implementation Goals

Refactor `apps/web/` to a Server-First Next.js 16 App Router architecture:

- Eliminate all internal `index.ts` barrel exports and switch every import to direct source file imports.
- Introduce a Server-side API fetching layer (`lib/api/server-client.ts`, `lib/api/server-auth.ts`) with cookie forwarding and refresh handling.
- Eliminate the monolithic `dashboard.tsx` Client Component; compose the dashboard directly in `app/(app)/(root)/page.tsx` using async Server Components, independent `<Suspense>` boundaries, and minimal Client Controls.
- Convert non-interactive components (`not-found.tsx`, `loading-button.tsx`, `sync-stage-stepper.tsx`, `queue-hero.tsx`, `entitlement-matrix.tsx`, `operations-rail.tsx`, `log-detail.tsx`, `sync-detail.tsx`) to Server Components, extracting a small `CopyButton` Client Component where clipboard interaction is needed.
- Reduce over-componentization by removing `logs-header.tsx` and inlining page-specific headers directly in `page.tsx`.
- Keep `apps/web/app/loading.tsx` as the single global `loading.tsx`.

## Affected Files

- **Renamed/Deleted Barrels**: Rename `types/index.ts` -> `types/domain.ts`, `features/requests/types/index.ts` -> `features/requests/types/request-filters.ts`; delete all 13 barrel `index.ts` files.
- **Created**: `lib/api/server-client.ts`, `lib/api/server-auth.ts`, `components/ui/copy-button.tsx`, `features/dashboard/services/dashboard-service.ts`, `features/dashboard/components/{dashboard-controls,dashboard-controls-loader,dashboard-telemetry,dashboard-operations}.tsx`, `features/logs/services/log-server-service.ts`, `features/sync/services/sync-server-service.ts`.
- **Deleted**: `features/dashboard/components/dashboard.tsx`, `features/logs/components/logs-header.tsx`.
- **Modified**: All files importing from barrels, plus `app/(app)/(root)/page.tsx`, `app/(app)/logs/page.tsx`, `app/(app)/logs/[id]/page.tsx`, `app/(app)/sync/[id]/page.tsx`, `log-detail.tsx`, `sync-detail.tsx`, `logs-data-table.tsx`, `not-found.tsx`, `loading-button.tsx`, `sync-stage-stepper.tsx`, `queue-hero.tsx`, `entitlement-matrix.tsx`, `operations-rail.tsx`, `dashboard-skeleton.tsx`.

## Verification Approach

- Verify zero `index.ts*` files remain in `apps/web/` (excluding `node_modules`/`.next`) and only `apps/web/app/loading.tsx` exists.
- Run `pnpm --filter @repo/web check-types`, `pnpm --filter @repo/web lint`, `pnpm --filter @repo/web build`, and Prettier check.
