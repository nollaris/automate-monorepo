# Dashboard Redesign Plan

## Implementation Goals

Redesign the Overview Dashboard (`apps/web/app/(app)/(root)/`) from scratch using a cohesive Hospital IT Provisioning Command Desk aesthetic, grounded in the real data and workflows across all pages of the Automate monorepo (`/requests`, `/history`, `/sync`, `/logs`, `/users`, `/settings`).

### Cross-Page Data & Format Evaluation

| Source Page | Data Selected for Dashboard | Presentation Format | Role Visibility |
| --- | --- | --- | --- |
| `/requests` & `/history` | `getSummary({ hospital })` (`total`, `completed`, `pending`, `entitlement_counts`, `daily_intake`, `recent_records`) + `getFilterOptions()` (`hospitals`) | **Command Bar** with live hospital filter + **Queue Balance Hero** (pending backlog, completion rate, provisioned total) + **7-Day Intake vs Provisioned SVG Chart** + **Entitlement Demand Matrix** (clickable links to `/requests?scope=...`) + **Priority Action Queue Table** (`recent_records`) | All roles (`admin`, `operator`, `audit`) |
| `/sync` | `syncService.getCurrentJob()`, `syncService.getHistory(5)`, `settingsService.getAutoSyncSettings()` | **Portal Sync Pulse** card showing live job state/progress or last sync run summary, records count, and auto-sync schedule with link to `/sync` | `admin` only |
| `/logs` | `auditService.getLogs({ page: 1, limit: 6 })` | **Recent Audit Stream** compact timeline showing latest actions, actor, target, status, and timestamp with link to `/logs` | `admin`, `audit` |
| `/users` & `/settings` | `userService.listUsers()` (active/disabled/must-change-password counts) & `settingsService.getDbStats()` (`db_size_bytes`, record counts) | **Directory & System Footprint** compact summary strip inside the admin operations rail (no full tables or destructive controls) | `admin` only |

### Design Token & Layout Direction

- **Palette**: Clinical Cobalt (`--primary`), Clinical Pure White / Deep Slate (`--background`, `--card`), Operational Amber (`#D97706` / `#F59E0B`) for pending backlog, Provisioned Emerald (`#059669` / `#34D399`) for completed/healthy states.
- **Typography**: `Inter` / `Geist` (`--font-sans`) + `Noto Sans Thai` (`--font-thai`) for bilingual hospital & requester copy, `JetBrains Mono` (`--font-mono` + `tabular-nums`) for `Ref No`, counts, rates, and timestamps. Sentence-case labels throughout; no all-caps eyebrows or decorative gradients.
- **Layout**: Asymmetric 12-column Command-Desk layout:
  1. **Command Header**: Greeting/context, hospital filter selector, and quick navigation actions.
  2. **Hero Telemetry Band (5 + 7 cols)**: Queue Balance & SLA Hero (left) + Interactive 7-day SVG Intake & Provisioning Chart (right).
  3. **Analytical & Operations Band (5 + 7 cols, or full-width for `operator`)**: Entitlement Demand Matrix (left) + Role-Aware Operations & Audit Rail (right: Portal Sync Pulse + Recent Audit Stream + System Footprint for `admin`; Recent Audit Stream for `audit`; Workload/Hospital breakdown for `operator`).
  4. **Priority Action Queue**: Enhanced `RecentRequestsTable` with hospital badges, entitlement badges, assignee/status, and direct `Provision` / `View` action.

## Affected Files

- `apps/web/app/(app)/(root)/_components/dashboard.tsx` — Main dashboard orchestrator, hospital filter state, role-aware queries, loading skeletons, and asymmetric grid layout.
- `apps/web/app/(app)/(root)/_components/queue-hero.tsx` — New Queue Balance & SLA Hero component (replaces `kpi-cards.tsx`).
- `apps/web/app/(app)/(root)/_components/intake-velocity-chart.tsx` — New interactive 7-day SVG stacked bar + trend chart (replaces `provisioning-chart.tsx` chart portion).
- `apps/web/app/(app)/(root)/_components/entitlement-matrix.tsx` — New interactive 5-scope Entitlement Demand Matrix linking to `/requests?scope=...`.
- `apps/web/app/(app)/(root)/_components/operations-rail.tsx` — New role-aware Operations & Audit Rail (Portal Sync Pulse, System Footprint, and Recent Audit Stream).
- `apps/web/app/(app)/(root)/_components/columns.tsx` — Updated columns including `Hospital` badges, `Requester` (TH/EN), `Scope` badges, `Status` + `Assignee`, `Logged At`, and `Action`.
- `apps/web/app/(app)/(root)/_components/recent-requests-table.tsx` — Updated table toolbar with pending/completed context and links to `/requests` & `/history`.
- Remove unused legacy components if replaced (`kpi-cards.tsx`, `provisioning-chart.tsx`, `stats-graph.tsx`, `recent-logs-card.tsx`) or keep clean.

## Implementation Steps

1. Create `queue-hero.tsx`, `intake-velocity-chart.tsx`, and `entitlement-matrix.tsx` for the core provisioning telemetry.
2. Create `operations-rail.tsx` to surface role-gated `/sync`, `/logs`, `/users`, and `/settings` summaries cleanly.
3. Update `columns.tsx` and `recent-requests-table.tsx` to include hospital badges, bilingual requester names, and direct queue/history links.
4. Rewrite `dashboard.tsx` to coordinate hospital filtering, role-gated queries, error handling, and responsive loading skeletons.
5. Remove obsolete unused dashboard subcomponents (`kpi-cards.tsx`, `provisioning-chart.tsx`, `stats-graph.tsx`, `recent-logs-card.tsx`).

## Verification Approach

- Run `pnpm check-types` across the monorepo to verify TypeScript types and `@repo/api-client` compatibility.
- Run `pnpm lint` and `pnpm format:check` to ensure ESLint, Prettier, and Ruff compliance.
- Verify responsive layout and dark/light semantic tokens in code review.
