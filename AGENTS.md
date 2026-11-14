# AGENTS.md

## Project

AccessOps is an internal IT sysadmin tool for access requests: Active Directory accounts and mailboxes (Exchange / O365). It is not a clinical app. Do not use medical metaphors, imagery or copy.

Main user loop: open request → verify identity → pick username candidate → copy password → copy PowerShell script (AD or mailbox) → run it → mark completed.

## Rules

- Stay inside `apps/web`. Do not change `apps/api` or API contracts.
- Visual and UX changes only. Keep behavior, API calls, auth, RBAC and tests working.
- Do not rename routes, exported components or props that tests rely on (`apps/web/tests/`) without updating the tests.
- Keep existing comments and docstrings unrelated to your change.
- Do not add dependencies beyond fonts without asking.
- Before reporting done, run `pnpm --filter web test`, lint and typecheck.

## Design system ("Provisioning Desk")

Tokens live in `apps/web/app/globals.css` (light and dark variants).

| Name           | Hex       | Use                       |
| -------------- | --------- | ------------------------- |
| Paper          | `#F6F6F3` | Light background          |
| Graphite       | `#1D2330` | Text, dark background     |
| Directory blue | `#2F5BEA` | Primary actions, AD items |
| Mailbox violet | `#7A4FD6` | Email / Exchange items    |
| Done green     | `#1F8F5F` | Completed                 |
| Pending amber  | `#D98A00` | Pending                   |

Blue always means AD, violet always means mailbox. Red is for failed or destructive.

**Type:** Geist Sans (UI, headings), JetBrains Mono (usernames, ref numbers, passwords, scripts, timestamps), Noto Sans Thai (Thai fallback). Loaded via `next/font` in `app/layout.tsx`. Keep line length under 80 characters.

**Layout**

- Slim icon rail with labels (72px); mobile uses a drawer.
- Requests: full-width dense table. Row click goes to `/requests/[ref_no]/view`.
- Request view: full-page desk with identity, entitlement indicators, username chips, password generator, terminal-style script panel (tabs: AD account, Mailbox, Exchange Hybrid) and a prominent "Copy script" button.
- Dashboard: "Needs action" queue plus a one-line count strip. No row of identical KPI cards.
- Status: colored left edge and a small dot, not heavy pills.
- Login: plain, centered, left-aligned form. No gradients.
- Text left-aligned; numbers right-aligned in tables.
- Terminal panels (script, sync log, JSON viewer): `#11151c` ground, JetBrains Mono.
- Danger-zone actions: list rows with a red left edge, not large cards. Confirmations state exactly what is deleted and how many records. Reset keeps the typed `RESET` confirmation.

**Motion:** none on page load. Only respond to user actions (copy confirmation, status change). Respect `prefers-reduced-motion`.

**Avoid**

- All-caps tracked labels
- Numbered markers where there is no real sequence
- Gradient washes
- One radius and one shadow on everything
- `#F4F1EA` plus terracotta
- Near-black ground with a neon accent
- Legacy `slate-*`, `rose-*`, `emerald-*`, `rounded-xl`, `rounded-2xl` classes

**Writing:** sentence case, active voice, plain verbs ("Copy script", "Mark completed"). Errors say what happened and how to fix it. Use the same name for an action across the whole flow.

**Quality floor:** responsive down to mobile, visible keyboard focus, AA contrast, light and dark themes both checked.
