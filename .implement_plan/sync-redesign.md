# Implementation Plan: Redesign `/sync` Portal Synchronization UI

- **Goal:** Reshape `/sync` (`apps/web/app/(app)/sync/`) into a compact, high-signal Provisioning Desk execution console that delivers staged synchronization feedback, safer credential handling with log redaction, reduced vertical footprint via a collapsible monitor, and a full Synchronization History table powered by `syncService.getHistory()`.

## Design Direction (`frontend-design` Brief)

- **Subject & Audience:** AccessOps Portal Synchronization console used by IT operators and administrators to crawl employee IT access requests from Paolo and Phyathai hospital portals.
- **Color (from `packages/ui/src/styles/globals.css`):**
  - Paper `#F6F6F3` (`--background` light) / Terminal `#11151C` (`--background` dark) — page canvas and `crawler.stdout` terminal ground
  - Graphite `#1D2330` (`--foreground` light) / `#F3F4F6` (`--foreground` dark) — primary ink
  - Directory Blue `#2F5BEA` (`--primary`) — primary Start action, active stage indicator, focus rings
  - Done Green `#1F8F5F` (`--color-done`) — `Completed` status dot & stage check
  - Pending Amber `#D98A00` (`--color-pending`) — `Cancelled` status dot & caution banner
  - Destructive Red `#DC2626` (`--destructive`) — `Failed` / authentication error feedback & Cancel action
- **Typography:**
  - **Geist Sans** (`--font-geist`) + **Noto Sans Thai** (`--font-thai`) in sentence case (no ALL-CAPS tracked labels).
  - **JetBrains Mono** (`--font-mono`, `tnum`/`zero`) for Execution IDs, scope keys (`all`, `paolo`, `phyathai`), timestamps, request counts, progress percentages, and `crawler.stdout` output.
  - Descriptions and error guidance kept under 80ch (`max-w-prose`).
- **Layout Concept:**
  - Top: Page title + compact **5-stage execution stepper** (visible when a job is running or recently finished: `Connecting to portal` → `Authenticating` → `Fetching access requests` → `Processing requests` → `Synchronization completed`).
  - Upper workspace: Compact **Configuration & Credentials** panel (2-column on `lg+`: left = 3 compact network scope rows; right = credential inputs with active scope indicator, password visibility toggle, and inline auth error alert).
  - Middle: **Collapsible Live Execution Monitor** — defaults to a compact 1-line status bar when idle (saving ~260px of vertical space), auto-expands when a job starts or errors, and uses a bounded `h-48` terminal ground (`#11151C`).
  - Bottom: **Synchronization History** full-width dense `DataTable` (`md+`) / compact row list (`375px+`) with Execution ID, Portal/network, Started & Completed timestamps, Requests processed, Success/failure counts, and Execution status.

```text
Desktop (>= 1024px)
+-----------------------------------------------------------------------+
| Portal Synchronization                                  [● Running]   |
| Synchronize employee access requests from Paolo and Phyathai portals  |
+-----------------------------------------------------------------------+
| [1. Connecting] -> [2. Authenticating] -> [3. Fetching] -> ...        |
+-----------------------------------------------------------------------+
| Scope:                         | Credentials for: All Networks        |
| (•) All Networks        all    | [Username / ID          ]            |
| ( ) Paolo Group         paolo  | [Password          ][👁]            |
| ( ) Phyathai Group      phyat. | Not stored · Used for active crawl   |
|                                |         [ ▶ Authenticating... ]      |
+-----------------------------------------------------------------------+
| [>_] Live Execution Monitor · Job #abc123   [● running 45%] [Collapse]|
| --------------------------------------------------------------------- |
| Fetching access requests...                                      45%  |
| [===========================----------------------------------------] |
| > crawler.stdout (sanitized)                     [x] Auto-scroll Copy |
|   › Connected to portal                                               |
|   › Authenticated session                                             |
+-----------------------------------------------------------------------+
| Synchronization History                                 30 runs · [↻] |
| Exec ID | Network  | Started        | Completed      | Req | Ok/Err | Status   |
|---------+----------+----------------+----------------+-----+--------+----------|
| #9f2a1c | all      | 20/11 13:05:10 | 20/11 13:06:02 |  14 | 14 / 0 | ● Done   |
| #8e1b04 | paolo    | 20/11 09:00:01 | 20/11 09:00:12 |   0 |  0 / 1 | ● Failed |
+-----------------------------------------------------------------------+

Mobile (375px)
+-----------------------------------+
| Portal Synchronization            |
| [Configuration & Credentials]     |
|   Scope: All / Paolo / Phyathai   |
|   Username / Password [👁]        |
|   [ ▶ Start synchronization ]     |
+-----------------------------------+
| [>_] Monitor · Idle    [Expand v] |
+-----------------------------------+
| Synchronization History           |
| | #9f2a1c · all        ● Done     |
| | 20/11 13:05 -> 13:06 · 14 req   |
+-----------------------------------+
```

- **Principles & Self-Critique:**
  - *Spend boldness in one place:* The **5-stage Execution Stepper + transitioning Start button** gives immediate operational clarity without needing to read raw `crawler.stdout` lines, while keeping the terminal monitor collapsible so the page stays compact.
  - *Critique against generic defaults:* Avoided static, oversized empty terminal boxes (`h-64`) pushing history below the fold; avoided heavy bordered pills on every table cell (using status dots + labels); avoided printing any password or credential hints in logs.

## Files

- `apps/web/app/(app)/sync/_components/sync-view.tsx` — Refactor layout for tighter vertical density; implement 5-stage execution feedback & transitioning Start button; add credential scope label, password visibility toggle (`Eye`/`EyeOff`), inline auth error alert, and client-side log sanitization; make Live Execution Monitor collapsible (compact when idle, auto-expanded on run/error); integrate `SyncHistoryTable` and invalidate `syncKeys.history()` on job completion/error/cancel.
- `apps/web/app/(app)/sync/_components/sync-stage-stepper.tsx` — **New:** Compact 5-stage horizontal/responsive progress stepper (`Connecting to portal`, `Authenticating`, `Fetching access requests`, `Processing requests`, `Synchronization completed`) derived from `SyncJob.step`, `progress`, `message`, and `status`.
- `apps/web/app/(app)/sync/_components/sync-history-table.tsx` — **New:** Synchronization History table (`DataTable` on `md+`, compact left-edged rows on `< md`) displaying Execution ID, Portal/network, Started & Completed timestamps, Requests processed, Success/failure counts, Execution status, and optional log inspection modal.
- `apps/web/app/(app)/sync/loading.tsx` — Update skeleton to match the compact config card, collapsed monitor bar, and history table.

## Step-by-Step Execution Plan

1. **Step 1 — Branch Setup**
   - Create a dedicated branch from the current HEAD before editing any code: `git checkout -b style/sync-page-desk`.

2. **Step 2 — Log Sanitization & Stage Helper (`sync-stage-stepper.tsx`)**
   - Create `apps/web/app/(app)/sync/_components/sync-stage-stepper.tsx`.
   - Define the 5 canonical stages in order:
     1. `Connecting to portal`
     2. `Authenticating`
     3. `Fetching access requests`
     4. `Processing requests`
     5. `Synchronization completed`
   - Export `resolveSyncStage(job: SyncJob | null, isSubmitting: boolean)` to map `job.step`, `job.progress`, `job.message`, and `job.status` into the active stage index, label, and error/cancelled state.
   - Render a compact responsive stepper (`ol` with `aria-label="Synchronization progress"`) using Provisioning Desk tokens (`--color-primary` for active, `--color-done` for completed, `--color-destructive` for failed).

3. **Step 3 — Synchronization History Table (`sync-history-table.tsx`)**
   - Create `apps/web/app/(app)/sync/_components/sync-history-table.tsx`.
   - Use `DataTable` (`md+`) and a compact left-edged mobile list (`375px+`) consuming `SyncHistoryItem[]` from `syncService.getHistory(30)`.
   - Columns:
     - `Execution ID` (monospace, left-aligned)
     - `Portal / Network` (`scope` + `source`, left-aligned)
     - `Started` & `Completed` timestamps (monospace `tabular-nums`, left-aligned)
     - `Requests` (`records_count`, right-aligned `tabular-nums`)
     - `Success / Failed` (derived from `records_count` + `status`, right-aligned `tabular-nums`)
     - `Status` (dot + label: `Completed`, `Failed`, `Cancelled`, `Running`, left-aligned)
     - `Logs` action button opening a sanitized log viewer `AppDialog` when `item.logs` is non-empty.

4. **Step 4 — Refactor `SyncView` (`sync-view.tsx`)**
   - **Query & Cache Wiring:** Add `useQuery` for `syncKeys.history(30)` (`syncService.getHistory(30)`), and invalidate `syncKeys.history()` alongside `requestKeys` when `currentJob.status` transitions to `completed`, `error`, or `cancelled`.
   - **Credential Handling:**
     - Show active target scope badge/label inside the credentials panel (`Credentials for: All Networks / Paolo / Phyathai`) + "Not stored · Used only for active crawl" note.
     - Add password visibility toggle (`Eye` / `EyeOff` button with `aria-label`).
     - Detect auth-related errors from `actionError` or `currentJob.error` and display an inline `StatusAlert` inside the credentials panel with clear remediation guidance.
     - Sanitize `currentJob.logs` (redacting typed password and `password=` / `token=` / `secret=` patterns) before rendering in `crawler.stdout` and before `handleCopyLogs`.
   - **Execution Feedback:**
     - Render `<SyncStageStepper />` when a job is running or recently finished.
     - Transition the Start button text/state dynamically (`Connecting to portal...`, `Authenticating...`, `Fetching access requests...`, `Processing requests...`, `Synchronization completed`).
   - **Vertical Space Optimization:**
     - Tighten Scope + Credentials card spacing.
     - Make Live Execution Monitor collapsible (`isMonitorExpanded`: collapsed 1-line bar when idle, auto-expanded when `isRunning` or `status === "error"`, manual toggle button anytime, terminal height `h-48`).
   - **History Section:** Mount `<SyncHistoryTable />` below the monitor with manual refresh button.

5. **Step 5 — Update Loading Skeleton (`loading.tsx`)**
   - Update `apps/web/app/(app)/sync/loading.tsx` to match the compact Scope/Credentials card, 1-line collapsed monitor bar, and Synchronization History table skeleton.

6. **Step 6 — Verification & Quality Floor**
   - Run `pnpm --filter web lint` and `pnpm --filter web check-types`.
   - Verify Light & Dark themes, keyboard focus on all interactive controls, and `375px` / `768px` / `1280px` layouts.
   - Commit changes in focused, atomic commits on `style/sync-page-desk`.

## Impact

- **Routes & API:** No route changes (`/sync`). Uses existing endpoints via `syncService.getCurrentJob`, `syncService.getJob`, `syncService.startJob`, `syncService.cancelJob`, and `syncService.getHistory`.
- **Components & Props:** `SyncView` remains the default client view for `apps/web/app/(app)/sync/page.tsx`. Zero edits to `packages/ui/*` and zero new dependencies.

## Out of scope

- Modifying FastAPI backend endpoints (`apps/api`) or crawler logic.
- Persisting portal credentials in localStorage, cookies, or database.
- Adding WebSocket/SSE if polling `syncService.getJob` is already in place.

## Verification

- `pnpm --filter web lint`
- `pnpm --filter web check-types`
- `pnpm --filter web build`
- Manual browser check across Light & Dark themes, keyboard focus traversal, and `375px` / `768px` / `1280px` viewports on `/sync`.

## Risks and open questions

1. **Success / failure counts in History (`SyncHistoryItem`):** The existing `GET /api/v1/sync/history` response (`SyncHistoryItem` in `apps/web/lib/api.ts`) returns `records_count`, `status`, and `message`, rather than separate `success_count` and `failure_count` fields. In the frontend-only plan, we can derive `Success / Failure` from `records_count` + `status` (e.g., `14 / 0` when `completed`, `0 / 1` when `error`), or extend `apps/api` to return explicit counts. Confirm if frontend derivation is sufficient for now.
2. **Stage mapping:** `SyncJob.step` and `SyncJob.progress` come from the backend job runner. Confirm whether mapping by `step` keywords + `progress` thresholds (`0–19%` Connecting, `20–39%` Authenticating, `40–69%` Fetching, `70–99%` Processing, `100%` Completed) matches the actual crawler steps emitted by `apps/api`.
