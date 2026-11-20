# Implementation Plan: Redesign `/` Dashboard Overview (Chart, Request Queue & Activity Logs)

> **Updated Plan:** Removed Last Sync time stats per user request.

- **Goal:** Reshape the `/` Dashboard (`apps/web/app/(app)/(root)/`) into a high-signal Provisioning Desk overview featuring a provisioning chart, request queue list, and recent activity logs feed, built strictly with shadcn/ui components, TanStack Query, and design tokens from `apps/web/app/globals.css`.

- **Files:**
  - `apps/web/app/(app)/(root)/_components/dashboard.tsx` — Orchestrate `requestService.getSummary()` and `auditService.getLogs({ limit: 8 })` (RBAC-gated for `admin` / `audit`) via TanStack Query; assemble the new asymmetric layout.
  - `apps/web/app/(app)/(root)/_components/kpi-cards.tsx` — Keep the single-line count strip ("Total requests", "Needs action", "Provisioned").
  - `apps/web/app/(app)/(root)/_components/provisioning-chart.tsx` — **New:** Pure SVG/CSS chart inside a shadcn `Card` visualizing queue completion ratio (`Pending` vs `Provisioned`), entitlement mix (`AD`, `Mailbox`, `Net/Web/VPN`), and recent daily request volume using semantic tokens (`--color-ad-blue`, `--color-mail-violet`, `--color-done`, `--color-pending`).
  - `apps/web/app/(app)/(root)/_components/recent-logs-card.tsx` — **New:** Compact activity logs feed inside a shadcn `Card` showing the latest 6–8 audit events with colored action dots, actor, timestamp, and link to `/logs`.
  - `apps/web/app/(app)/(root)/_components/recent-requests-table.tsx` — Add quick queue filter (`Needs action` / `All recent`) above the existing shadcn `DataTable` so operators can triage pending items or inspect all recent requests directly from `/`.

- **Approach:**
  1. **Data Fetching (TanStack Query):**
     - `requestService.getSummary()` for `total`, `completed`, `pending`, and `recent_records`.
     - `auditService.getLogs({ page: 1, limit: 8 })` (enabled only when `user?.role === "admin" || user?.role === "audit"`).
  2. **Visual & Layout Structure:**
     - Top: Page title + one-line count strip (`KpiCards`).
     - Middle (`grid-cols-1 lg:grid-cols-12 gap-4`): `ProvisioningChart` (7 cols) + `RecentLogsCard` (5 cols, or full-width chart when `operator` has no log access).
     - Bottom: `RecentRequestsTable` with `Needs action` / `All recent` toggle.
  3. **Design Tokens & Rules:**
     - Zero hardcoded hex values, zero `rounded-xl`/`rounded-2xl`, zero identical KPI card rows, zero gradients.
     - Responsive at 375px, 768px, 1024px, and 1280px with visible keyboard focus and light/dark AA contrast.

- **Impact:**
  - **Routes & API:** No backend or route changes required (uses existing `/api/v1/requests/summary` and `/api/v1/logs`).
  - **Packages:** Zero new dependencies; zero edits to `packages/ui/*`.

- **Out of scope:**
  - Last Sync time stats on `/`.
  - Adding `recharts` or external charting libraries without approval.
  - Modifying FastAPI backend endpoints (`apps/api`).

- **Verification:**
  - `pnpm --filter web lint`
  - `pnpm --filter web check-types`
  - `pnpm --filter web build`
  - Manual browser verification across light & dark themes and 375px / 768px / 1024px / 1280px viewports on `/`.

- **Risks and open questions:**
  1. **Chart data source:** `/api/v1/requests/summary` currently returns aggregate counts (`total`, `completed`, `pending`) and the top 10 `recent_records`. Confirm building the chart from this existing endpoint (frontend-only), or extending `GET /api/v1/requests/summary` in `apps/api`.
  2. **Chart library:** This plan uses a lightweight custom SVG/CSS chart (zero new dependencies per `AGENTS.md`). Confirm if you prefer `recharts` + shadcn `Chart` instead.
