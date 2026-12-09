# Plan: Split `/requests` (Pending Only) & Add `/history` (Closed Requests)

## Goals

1. Restrict `/requests` (`Requests Queue`) to display only requests with `pending` status (`status = "pending"`), removing the status filter dropdown from the toolbar while keeping active queue actions (`Auto-assign`, `Export CSV`, `Import PDF`).
2. Add a dedicated `/history` route (`Requests History`) and `/history/[id]` detail route to display all closed (`completed`) requests (`status = "completed"`), completely separated in URL space from `/requests` and `/requests/[id]`.

## Affected Files & Components

- `apps/web/app/(app)/_components/app-sidebar.tsx` — Add `Requests History` (`/history`) navigation item.
- `apps/web/app/(app)/_components/nav-main.tsx` — Tighten active route prefix matching (`pathname === item.url || pathname.startsWith(`${item.url}/`)`).
- `apps/web/app/(app)/_components/site-header.tsx` — Add `/history` breadcrumb title (`Requests History`).
- `apps/web/app/(app)/requests/_components/requests-queue.tsx` — Support `mode?: "pending" | "history"`, fixed `status`, parameterized `basePath` (`/requests` or `/history`), mode-specific headers/actions, and optimistic removal on status toggle.
- `apps/web/app/(app)/requests/_components/requests-table.tsx` — Support `hideStatusFilter` and `mode` props, history empty state, and `Closed At` / `Closed By` columns in history mode.
- `apps/web/app/(app)/requests/_components/columns.tsx` — Add `Closed At` (`completed_at`) and `Closed By` (`completed_by_username`) columns when in `history` mode.
- `apps/web/app/(app)/requests/_components/request-detail.tsx` — Accept `basePath?: "/requests" | "/history"` for `backHref` and `returnTo` validation.
- `apps/web/app/(app)/requests/page.tsx` — Pass `mode="pending"` to `RequestsQueue`.
- `apps/web/app/(app)/history/page.tsx` — New route rendering `<RequestsQueue mode="history" />`.
- `apps/web/app/(app)/history/loading.tsx` — Loading skeleton for `/history`.
- `apps/web/app/(app)/history/[id]/page.tsx` — New detail route rendering `<RequestDetail basePath="/history" />`.
- `apps/web/app/(app)/history/[id]/loading.tsx` — Loading skeleton for `/history/[id]`.

## Implementation Steps

1. Update sidebar, `NavMain` active-state matching, and `SiteHeader` breadcrumb for `/history`.
2. Refactor `RequestsQueue`, `RequestsTable`, `columns.tsx`, and `RequestDetail` to support `mode="pending" | "history"` and `basePath="/requests" | "/history"`.
3. Update `/requests/page.tsx` and create `/history/page.tsx`, `/history/loading.tsx`, `/history/[id]/page.tsx`, and `/history/[id]/loading.tsx`.
4. Run `pnpm lint`, `pnpm check-types`, `pnpm format:check`, and `pnpm build:web` (where available) to verify.

## Verification Approach

- Automated: `pnpm lint`, `pnpm check-types`, `pnpm format:check`, `pnpm build:web`.
- Manual: Verify `/requests` shows only `pending` requests, `/history` shows only `completed` requests, `/history/[id]` stays under `/history` and returns to `/history`, and toggling status moves items between `/requests` and `/history`.
