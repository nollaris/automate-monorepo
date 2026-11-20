# Implementation Plan: Redesign `/users` IAM Directory UI

- **Goal:** Reshape the `/users` IAM Directory (`apps/web/app/(app)/users/`) into a high-signal, Provisioning Desk–aligned operator & administrator directory with unified desktop/mobile actions, inline search and role/status filtering, and clean status-dot/typographic hierarchy—fixing the missing mobile "Add user" action, misaligned table columns, and overused pill badges.

## Design Direction (`frontend-design` Brief)

- **Subject & Audience:** AccessOps IAM Directory for healthcare IT administrators managing `admin`, `operator`, and `audit` accounts and their assigned hospital scopes (`hospital_codes`).
- **Color (from `packages/ui/src/styles/globals.css`):**
  - Paper `#F6F6F3` (`--background` light) / Terminal `#11151C` (`--background` dark) — canvas ground
  - Graphite `#1D2330` (`--foreground` light) / `#F3F4F6` (`--foreground` dark) — primary ink
  - Directory Blue `#2F5BEA` (`--primary`) — primary CTA ("Add user") and keyboard focus ring
  - Done Green `#1F8F5F` (`--color-done`) — `Active` account dot indicator
  - Pending Amber `#D98A00` (`--color-pending`) — `Must change` password state & Reset Password action
  - Destructive Red `#DC2626` (`--destructive`) — Delete user action & error alerts only (removed from `Admin` role badge)
- **Typography:**
  - **Geist Sans** (`--font-geist`) + **Noto Sans Thai** (`--font-thai`) for UI headings, full names, and labels in sentence case (no ALL-CAPS tracked labels).
  - **JetBrains Mono** (`--font-mono`, `tnum`/`zero`) for `username`, row index `#`, `hospital_codes`, and directory counts.
  - Line lengths kept under 80ch (`max-w-prose`) for descriptions and confirmation dialogs.
- **Layout Concept:**
  - Single-column dense workspace: Header with primary **"Add user"** button (visible at all breakpoints, fixing the current mobile gap) + one-line directory count strip (Total, Active, Disabled, Password reset pending).
  - Integrated filter & view toolbar: Search by username or full name + segmented role filter (`All`, `Admin`, `Operator`, `Audit`) + status filter (`All`, `Active`, `Disabled`) + `DataTableViewOptions`.
  - Full-width dense table on `md+` with left-aligned text and right-aligned `#` index; compact, scannable account rows on `< md` (`375px+`) that include hospital scopes and a subtle colored left edge for disabled/pending-password accounts.

```text
Desktop (>= 768px)
+-----------------------------------------------------------------------+
| IAM Directory                                            [+ Add user] |
| Manage operator, audit, and administrator access scopes               |
| 12 accounts · 10 active · 2 disabled · 3 must change password         |
+-----------------------------------------------------------------------+
| [Search username or name...]  [All | Admin | Operator | Audit] [Cols] |
+-----------------------------------------------------------------------+
|  # | Account          | Role      | Hospitals     | Status   | Actions|
|----+------------------+-----------+---------------+----------+--------|
|  1 | somchai.k (You)  | Admin     | BPK, PTH1 +2  | ● Active | ✎ 🔑   |
|    | Somchai K.       |           |               |          |        |
|  2 | nida.p           | Operator  | PTH2          | ● Active | ✎ 🔑 🗑|
|    | Nida P.          |           |               | ◔ Reset  |        |
+-----------------------------------------------------------------------+

Mobile (375px)
+-----------------------------------+
| IAM Directory        [+ Add user] |
| 12 accounts · 10 active · 2 dis.  |
+-----------------------------------+
| [Search username or name...]      |
| [All | Admin | Operator | Audit]  |
+-----------------------------------+
| | somchai.k (You)        Admin    |
| | Somchai K.           ● Active   |
| | BPK  PTH1  +2                   |
| | Password: Normal     [Edit][Key]|
+-----------------------------------+
```

- **Principles & Self-Critique:**
  - *Spend boldness in one place:* The directory's clarity comes from combining `username` + `full_name` into a crisp two-line identity cell and replacing heavy bordered `StatusBadge` pills on roles/statuses with quiet dot indicators and icon-paired labels—keeping visual noise low so hospital scopes and pending password resets stand out immediately.
  - *Critique against generic defaults:* Avoided a row of 4 identical KPI stat cards at the top (using a single-line count strip instead, matching `/` Dashboard); avoided `rounded-xl`/`rounded-2xl` cards, gradient washes, and red `destructive` styling on the `Admin` role (red is reserved for destructive/failed states per `AGENTS.md`).

## Files

- `apps/web/app/(app)/users/_components/users-view.tsx` — Move **"Add user"** button into the page header so it is accessible on mobile (`375px`) and desktop; add one-line directory count strip; add client-side search (`username` / `full_name`) and role/status filter state; upgrade mobile account list rows to show `hospital_codes`, left-edge status accent, and consistent actions; refine delete `AlertDialog` copy to state exact impact (1 account + hospital scope assignments).
- `apps/web/app/(app)/users/_components/columns.tsx` — Align `#` right (`text-right`), text columns left (`text-left`); combine `username` + `full_name` or keep crisp scannable columns with dot-paired status (`● Active` / `○ Disabled`), `Admin`/`Operator`/`Audit` icon+label without `destructive`/`ad` misuse, and hospital code chips capped at 3 with `+N` overflow tooltip/title.
- `apps/web/app/(app)/users/loading.tsx` — Match the updated header, count strip, filter bar, and dense table skeleton layout so loading transitions do not jump.

## Approach

1. **Header & Count Strip (`users-view.tsx`):**
   - Place the primary `Add user` button in the top header row (`flex-row` on `sm+`, full-width or compact right-aligned on `375px`) so mobile admins can create accounts.
   - Add a compact one-line count strip below the subtitle showing total accounts, active count, disabled count, and accounts with `must_change_password`.
2. **Search & Role/Status Filtering (`users-view.tsx`):**
   - Add a client-side search input (`username` or `full_name`, case-insensitive) and compact filter controls for `Role` (`All`, `Admin`, `Operator`, `Audit`) and `Status` (`All`, `Active`, `Disabled`), plus a clear-filters action when empty results occur.
3. **Dense Table & Semantic Status Indicators (`columns.tsx`):**
   - Right-align `#` (`text-right`), left-align `Account`, `Role`, `Hospitals`, `Status`, `Password`, and right-align `Actions`.
   - Replace heavy bordered role/status pills with clean icon+text role labels (`Shield` for Admin, `UserCog` for Operator, `ClipboardCheck` for Audit) and `dot`-prefixed status labels (`--color-done` for Active, `--color-muted-foreground` for Disabled, `--color-pending` for Must change).
   - Cap visible hospital code badges per row (e.g., first 3 codes + `+N` indicator) to keep row height uniform.
4. **Mobile Row List & Delete Confirmation (`users-view.tsx`):**
   - Update the `< md` list to display `hospital_codes`, left-edge border indicator (`border-l-2` for disabled or password-reset-pending rows), and accessible action buttons (`Edit`, `Reset`, `Delete` with `aria-label`).
   - Update `AlertDialogDescription` to explicitly state what is deleted (`1 user account` and its hospital scope assignments).
5. **Loading Skeleton (`loading.tsx`):**
   - Align `UsersLoading` skeleton blocks with the new header, count strip, filter toolbar, and table rows.

## Impact

- **Routes & API:** No route changes (`/users`) and no backend/API changes (`userService.listUsers`, `createUser`, `updateUser`, `resetPassword`, `deleteUser` remain identical).
- **Components & Props:** `UsersView` props/exports unchanged; `getUserColumns` signature in `columns.tsx` remains compatible (or `getRoleBadge` helper is internal to `users-view.tsx` / `columns.tsx`). `UserFormModal` and `ResetPasswordModal` behavior unchanged.
- **Tokens & Dependencies:** Uses existing tokens from `apps/web/app/globals.css` and `packages/ui/src/styles/globals.css`; zero new dependencies; zero edits to `packages/ui/*`.

## Out of scope

- Backend pagination, server-side user filtering, or new API endpoints in `apps/api`.
- Modifying `UserFormModal` or `ResetPasswordModal` form schemas or password generation logic.
- Changes to `packages/ui/*` shared primitives.

## Verification

- `pnpm --filter web test`
- `pnpm --filter web lint`
- `pnpm --filter web typecheck`
- Manual check in browser across Light & Dark themes, keyboard focus traversal, and `375px` / `768px` / `1280px` viewports on `/users`.

## Risks and open questions

1. **Role badge visual treatment:** Currently `Admin` uses `tone="destructive"` (red) and `Operator` uses `tone="ad"` (blue). Moving to neutral/graphite icon+label (`Admin` with `Shield`, `Operator` with `UserCog`, `Audit` with `ClipboardCheck`) follows `AGENTS.md` ("Blue always means AD", "Red means failed or destructive"). Confirm if you want any subtle accent difference for `Admin` or prefer the clean neutral hierarchy.
2. **Column structure (`Username` + `Full Name`):** Should `Username` and `Full Name` be combined into one two-line `Account` cell (reducing horizontal scroll on `768px–1024px`) or kept as two separate sortable columns?
