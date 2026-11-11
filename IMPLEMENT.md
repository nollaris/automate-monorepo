# IMPLEMENT.md - UI/UX Redesign Brief ("Provisioning Desk")

> **Read this before touching any UI code.** It records the agreed direction, current progress and rules for the `apps/web` redesign. Update the **Status** section as you work.

## 1. Subject (confirmed by the user)

AccessOps is an **internal IT sysadmin tool**. It handles access requests for **Active Directory accounts and email mailboxes (Exchange / O365)**. It is NOT a clinical or hospital-system app, so do not use medical metaphors, imagery or copy.

Primary user loop: open a request, verify the identity, pick a username candidate, copy the generated password, copy the PowerShell script (AD or mailbox), run it, mark the request completed.

## 2. Goals

- Speed up that loop: fewer page loads, less scrolling, copy actions front and center.
- Replace the generic blue-SaaS look (slate cards, gradient logo tile, pill badges, identical KPI cards) with a distinctive, purposeful one.
- Keep all behavior, API calls, auth, RBAC and tests working. This is a visual and UX change, not a backend change.

## 3. Design plan

**Color tokens** (define in `apps/web/app/globals.css`, with light and dark variants):

| Name           | Hex       | Use                                      |
| -------------- | --------- | ---------------------------------------- |
| Paper          | `#F6F6F3` | Light background                         |
| Graphite       | `#1D2330` | Text and dark background                 |
| Directory blue | `#2F5BEA` | Primary actions, selection, **AD items** |
| Mailbox violet | `#7A4FD6` | **Email / Exchange items**               |
| Done green     | `#1F8F5F` | Completed                                |
| Pending amber  | `#D98A00` | Pending                                  |

Color carries meaning: blue means AD, violet means mailbox. Use it consistently.

**Type:** Geist Sans for UI and headings. JetBrains Mono for usernames, ref numbers, passwords and scripts. Noto Sans Thai as the Thai fallback. Load via `next/font` in `app/layout.tsx`. Use a clear type scale and keep line lengths under 80 characters.

**Layout:**

- Slim icon rail with labels, replacing the 256px sidebar (mobile: drawer).
- **Requests:** full-width high-density table workspace. Replaces the cramped 2-column split-pane layout to give the requests queue full horizontal screen space with comprehensive columns (Reference, Requester, Department & Hospital, Scope, Status, Created At, and Actions). Clicking any row navigates directly to `/requests/[ref_no]/view`.
- **Request Detail View (`/requests/[ref_no]/view`):** dedicated full-page provisioning desk with identity, entitlement indicators, username candidate chips, password generator, and the terminal-style **script panel** with "AD account", "Mailbox", and "Exchange Hybrid" tabs and prominent **Copy script** button.
- **Dashboard:** a "Needs action" queue plus a quiet one-line count strip. No row of four identical KPI cards.
- **Status:** a colored left edge and a small dot on rows, not heavy pills.
- **Login:** plain, centered, left-aligned form. No gradients.
- Left-aligned text throughout. Numbers are right-aligned in tables.

**Motion:** none on page load. Only responses to user action (copy confirmation, status change). Respect `prefers-reduced-motion`.

**Avoid:** all-caps tracked labels, numbered markers where there is no real sequence, gradient washes, one radius and one shadow on everything, `#F4F1EA` plus terracotta, and a near-black ground with a neon accent.

**Writing:** sentence case, active voice, plain verbs ("Copy script", "Mark completed"). Errors say what happened and how to fix it. Keep the same name for an action across the whole flow.

**Quality floor:** responsive down to mobile, visible keyboard focus, AA contrast, light and dark themes.

## 4. Scope and order

1. Design tokens and fonts (`globals.css`, `app/layout.tsx`)
2. Shell: `components/Sidebar.tsx`, `components/Header.tsx`
3. `components/ui/*` (Button, Card, Badge, Input, Modal, Alert, toggle-switch)
4. Login (`app/(auth)/login`)
5. Dashboard (`app/(app)/(root)`)
6. Requests full-width table workspace (`app/(app)/requests`) and dedicated view (`app/(app)/requests/[ref_no]/view`)
7. Remaining pages (sync, users, logs, settings) through shared components, then tidy as needed
8. Full redesign of Sync, Audit Logs and Settings (see detail below)
9. Transition Requests page from 2-column display to dedicated full-width table with row click navigation to `/requests/[ref_no]/view`

### Step 8 detail: Sync, Audit Logs, Settings

Step 7 only restyled headers and a few cards. Step 8 redesigns the full page bodies. Same tokens, fonts and rules as above. No API or behavior changes.

**8a. Sync** (`app/(app)/sync/_components/sync-view.tsx`, `sync-modal.tsx`)

- Replace remaining `slate/emerald/rounded-xl` styling with Provisioning Desk tokens (blue = primary, green = done, amber = running or pending, red = failed).
- Scope selector as compact radio rows. Optional credentials stay in a collapsed section.
- Job progress: slim progress bar with a status dot. The live log is a terminal panel (same look as the script panel on the requests page: `#11151c` ground, JetBrains Mono).
- Sync history: dense table with a left status edge, right-aligned counts, mono timestamps.
- Keep the rule that closing the modal does not stop the job.
- Empty and error states say what happened and what to do next.

**8b. Audit Logs** (`app/(app)/logs/_components/logs-data-table.tsx`)

- Restyle filter bar (search, action, user, date range, page size) with the new `Input` and `Button` styles. One compact row on desktop, stacked on mobile.
- Table: dense rows, mono timestamps and actor names, action shown as a small dot plus label (not heavy pills), detail opens in the restyled `Modal` with a mono, copyable JSON block.
- Pagination footer matches the requests table.

**8c. Settings** (`app/(app)/settings/_components/settings-view.tsx`)

- Finish the body: danger-zone actions (clear requests, clear logs, clear sync history, reset database) become a list of rows with a red left edge, not large colorful cards.
- Confirmation modals say exactly what will be deleted and how many records. The reset confirmation keeps its typed-confirmation input.
- Log retention options as a compact segmented control.

**Done when:** no `slate-*`, `rose-*`, `emerald-*`, `rounded-2xl` or `rounded-xl` classes remain in these three pages, light and dark themes both checked, and typecheck, lint and tests pass.

## 5. Rules for agents

- Stay inside `apps/web`. Do not change `apps/api` or the API contracts.
- Do not rename routes, exported component names or props that tests rely on (`apps/web/tests/`) without updating the tests.
- Keep existing comments and docstrings that are unrelated to your change.
- Run `pnpm --filter web test` (or the equivalent Vitest command), plus lint and typecheck, before reporting done.
- Do not add dependencies beyond fonts without asking the user.

## 6. Status

- [x] Subject confirmed by the user (IT sysadmin tool for AD and mailbox, not clinical)
- [x] Design plan written (this file)
- [x] Scope approved by user
- [x] 1. Tokens and fonts
- [x] 2. Shell
- [x] 3. UI components
- [x] 4. Login
- [x] 5. Dashboard
- [x] 6. Requests two-pane view
- [x] 7. Remaining pages
- [x] 8. Sync, Audit Logs, Settings full redesign
  - [x] 8a. Sync
  - [x] 8b. Audit Logs
  - [x] 8c. Settings
- [x] 9. Requests full-width table & navigation to `/requests/[ref_no]/view`

_Log notes below as you go (what changed, what's left, gotchas):_

- **Step 9 completed**: Removed the 2-column split-pane layout from `/requests` (`requests-view.tsx`), converting it into a full-width, high-density requests workbench table. Clicking any row navigates directly to `/requests/[ref_no]/view`. Added Next.js redirects in `next.config.ts` mapping `/request` and `/request/:path*` to `/requests/:path*`, and `/requests/[ref_no]` to `/requests/[ref_no]/view`. Enhanced `requests-table.tsx` with comprehensive columns: JetBrains Mono Reference & Employee ID tags, Requester name & title, Department & Hospital badges, Provisioning Scope (AD, Mailbox, Net, Web, VPN), semantic Status dot, and stopPropagation-protected quick actions (Status toggle, View link, Delete). Vitest (17 passed), TypeScript typecheck, ESLint (0 errors, 0 warnings), and Next.js production build (`next build`) all pass cleanly.
- **Step 8a completed**: Redesigned `sync-modal.tsx` and `sync-view.tsx` to completely remove all generic slate, emerald, rose, and rounded-xl styles. Implemented compact radio rows for hospital scope selection, slim progress bar with state indicator, terminal live-log monitor with auto-scroll and one-click copy, and high-density execution history table with status edges (`status-indicator-completed`, `status-indicator-pending`, red border for errors). Type check and Vitest passed.
- **Step 8b completed**: Redesigned Audit Logs (`logs-data-table.tsx`): built compact 12-column filter bar, high-density table with semantic dot indicators for actions, mono actor/target details, unified pagination matching the requests desk, and copyable JSON payload viewer in terminal styling. Type check and Vitest passed.
- **Step 8c completed**: Redesigned Settings (`settings-view.tsx`): danger-zone operations converted to structured list of rows with red left edge (`border-l-[3px] border-l-[#dc2626]`), exact record counts in confirmation dialogs, compact segmented control for log retention, and factory reset modal requiring typed `RESET` confirmation. Zero `slate-*`, `rose-*`, `emerald-*`, or `rounded-2xl` legacy classes remain in any of these views. Type check, ESLint (0 errors, 0 warnings), and Vitest (17 passed) all clean.

- **Step 1 completed**: Added color tokens (Paper `#f6f6f3`, Graphite `#1d2330`, AD Blue `#2f5bea`, Mailbox Violet `#7a4fd6`, Done `#1f8f5f`, Pending `#d98a00`), Geist Sans, JetBrains Mono, and Noto Sans Thai fonts loaded via `next/font/google` in `layout.tsx` and configured in `globals.css`. Fixed TS1149 casing import in `sync-view.tsx`. Type check and Vitest passed.
- **Step 2 completed**: Replaced 256px generic sidebar with compact, high-density desktop rail (72px) with micro-labels and mobile drawer (`components/Sidebar.tsx`), updated header with clean breadcrumbs, AD/Mailbox context indicators, and profile menu (`components/Header.tsx`). Type check and Vitest passed.
- **Step 3 completed**: Redesigned all base UI components (`components/ui/*`: `Button`, `Badge`, `Card`, `Input`, `Modal`, `Alert`, `ToggleSwitch`) to remove bubbly border-radii and generic shadows, replacing with crisp, dense, functional sysadmin styling adhering to the Provisioning Desk design tokens. Type check and Vitest passed.
- **Step 4 completed**: Redesigned Login and Change Password pages (`app/(auth)/login` and `app/(auth)/change-password`) with centered, non-gradient card layouts, left-aligned typography, clear operational hints, and clean error states. Type check and Vitest passed.
- **Step 5 completed**: Redesigned Dashboard (`app/(app)/(root)`): replaced bulky 4-card pastel KPI grid with a quiet 1-line count strip (`kpi-cards.tsx`) and an actionable priority provisioning queue table with left-edge status indicators (`status-indicator-pending`, `status-indicator-completed`), AD/Mailbox badges, and quick provision action triggers. Type check and Vitest passed.
- **Step 6 completed**: Built the two-pane interactive Provisioning Desk (`app/(app)/requests` and `app/(app)/requests/[ref_no]`): left pane displays the compact requests queue with immediate selection highlighting; right pane embeds the selected request with entitlement indicators, selectable username candidate chips, temporary password generator, and the terminal-style PowerShell Script panel (with AD User in Blue, Mailbox Script & Exchange Hybrid in Violet, and prominent one-click Copy feedback). Type check and Vitest passed.
- **Step 7 completed**: Aligned and polished remaining pages and modals (`UploadModal`, `IAM Directory UsersView`, `LogsHeader`, `SettingsView`) to use consistent Provisioning Desk design tokens, borders, and typography. Zero ESLint warnings, type checking clean, all unit and integration tests passing.
