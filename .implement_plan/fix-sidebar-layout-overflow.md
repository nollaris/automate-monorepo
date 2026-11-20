# Implementation Plan: Fix Sidebar Overlap & Horizontal Overflow Across All App Pages

- **Goal:** Prevent the fixed desktop `AppSidebar` from overlapping `SidebarInset` content on wide pages (`/`, `/requests`, `/requests/[ref_no]`, `/logs`, `/users`, `/sync`, `/settings`), and fix the Action filter `SelectValue` label in `/logs` without modifying any file in `packages/ui/*`.

- **Files:**
  - `apps/web/app/(app)/layout.tsx` — Remove the redundant inner `<div className="flex min-h-dvh w-full ...">` inside `SidebarProvider`, add `className="min-w-0"` to `<SidebarInset>`, and replace the nested `<main>` with `<div className="flex flex-1 min-w-0 w-full p-3 xs:p-4 sm:p-5">`.
  - `apps/web/app/(app)/logs/_components/logs-data-table.tsx` — Pass explicit display text (`selectedAction || "All Actions"`) inside `<SelectValue>` for the Action filter so `"__all__"` is never shown to the user.

- **Approach:**
  1. **Step 1 — Fix Flexbox `min-width` constraint in `apps/web/app/(app)/layout.tsx`:**
     - `SidebarProvider` already renders `<div className="group/sidebar-wrapper flex min-h-svh w-full ...">`. Move `pointer-events-none select-none` and `aria-hidden` (when `mustChangePassword` is true) onto `SidebarProvider` directly.
     - Add `className="min-w-0"` to `<SidebarInset>` so wide tables (`DataTable`) and `<pre>` blocks scroll inside their own `overflow-x-auto` containers instead of forcing `SidebarInset` wider than the remaining viewport and squishing `sidebar-gap`.
     - Replace the inner `<main className="flex flex-1 w-full p-3 xs:p-4 sm:p-5">` with `<div className="flex flex-1 min-w-0 w-full p-3 xs:p-4 sm:p-5">` so there is only one `<main>` landmark (`SidebarInset`) and flex shrinking propagates cleanly.
  2. **Step 2 — Fix Action `SelectValue` label in `apps/web/app/(app)/logs/_components/logs-data-table.tsx`:**
     - Update `<SelectValue placeholder="All Actions" />` to render `{selectedAction || "All Actions"}` inside `<SelectValue>` so the default state displays `"All Actions"` instead of `"__all__"`.
  3. **Step 3 — Verify & Commit:**
     - Run `pnpm --filter web lint`, `pnpm --filter web check-types`, and `pnpm --filter web build`.
     - Revert `apps/web/tsconfig.tsbuildinfo` if modified and commit only `apps/web/app/(app)/layout.tsx` and `apps/web/app/(app)/logs/_components/logs-data-table.tsx` on the current branch (`feat/shadcn-tanstack-migration`).

- **Impact:**
  - **Pages affected:** All 7 authenticated routes under `apps/web/app/(app)/` (`/`, `/requests`, `/requests/[ref_no]`, `/sync`, `/users`, `/logs`, `/settings`).
  - **Routes, API, Auth, RBAC:** None.
  - **Packages untouched:** Zero edits to `packages/ui/*`.

- **Out of scope:**
  - Modifying `packages/ui/src/components/sidebar.tsx`.
  - Changing table columns or adding mobile card layouts to `/requests` or `/logs`.

- **Verification:**
  - `pnpm --filter web lint`
  - `pnpm --filter web check-types`
  - `pnpm --filter web build`
  - Browser check at 1280px, 1024px, 768px, and 375px across `/`, `/requests`, `/requests/[ref_no]`, `/logs`, and `/users` (light & dark themes) confirming no sidebar overlap and no page-level horizontal scroll.

- **Risks and open questions:**
  - Confirm `SidebarProvider` in `packages/ui/src/components/sidebar.tsx` forwards `className` and `aria-hidden` to its root `div` (verified: spreads `...props` onto `div[data-slot="sidebar-wrapper"]`).
