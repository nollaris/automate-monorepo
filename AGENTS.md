# AGENTS.md

## Planning

Every code change needs a reviewed plan first. Do not edit any code until
the plan is approved.

1. Write the plan to `.implement_plan\<plan>.md` in the repo root. Overwrite the
   old one if it exists.
2. Stop and wait for review. Do not create a branch or edit code yet.
3. Start implementing only after the reviewer approves.
4. If the approach changes during the work, update `implement_plan.md`,
   mark the change, and ask for review again before continuing.

The plan must include:

- **Goal:** what changes and why, in one or two sentences.
- **Files:** every file you will create, edit, rename or delete, with a
  one-line reason for each.
- **Approach:** the steps you will take, in order.
- **Impact:** routes, exported components, props, API calls, tests and
  tokens that are affected.
- **Out of scope:** what you will not touch.
- **Verification:** how you will check it (commands, themes, breakpoints).
- **Risks and open questions:** anything the reviewer should decide.

Reading code and asking questions do not need a plan.

## Scope

- This is a visual and UX task. Keep behavior, API calls, auth, RBAC and
  tests working.
- Do not add dependencies other than fonts without asking.
- Change only what the approved plan lists. If you find something else
  that needs changing, add it to the plan and ask first.

## Workflow

1. Get the plan approved (see Planning).
2. Create a new branch before any change. Use a prefix that matches the
   work: `feat/`, `fix/`, `docs/`, `style/` (for example
   `style/request-view-desk`). Never commit to `main`.
3. Make the change in small, focused commits.
4. Before reporting done, run all three and fix failures:
   - `pnpm --filter web test`
   - `pnpm --filter web lint`
   - `pnpm --filter web typecheck`
5. In your report, list what changed, which checks passed, and anything you
   could not verify (for example a theme or breakpoint you did not check).

If a check fails and the fix is outside the approved plan, stop and report
it instead of working around it.

## Code rules

- Do not rename routes, exported components or props that tests rely on
  (`apps/web/tests/`) unless you update the tests in the same change.
- Keep existing comments and docstrings that are unrelated to your change.
- Never log, persist or put passwords in URLs, analytics or error
  messages. Passwords appear on screen only in the password generator.
- Use design tokens from `apps/web/app/globals.css`. Do not hardcode hex
  values in components.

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
| Terminal       | `#11151C` | Terminal panel ground     |

Color meaning:

- Blue always means AD. Violet always means mailbox.
- Red means failed or destructive.
- Never use color alone to carry meaning. Pair it with a label or icon
  (status dot plus text, for example).

### Type

- Geist Sans: UI and headings.
- JetBrains Mono: usernames, ref numbers, passwords, scripts, timestamps.
- Noto Sans Thai: Thai fallback.
- Load fonts with `next/font` in `app/layout.tsx`.
- Keep body text measure under 80 characters per line (about `max-w-prose`).

### Layout

- Navigation: slim icon rail with labels (72px). Mobile uses a drawer.
- Requests list: full-width dense table. Row click goes to
  `/requests/[ref_no]/view`.
- Request view: full-page desk with identity, entitlement indicators,
  username chips, password generator, terminal-style script panel and a
  prominent "Copy script" button.
  - Script tabs: AD account, Mailbox, Exchange Hybrid.
- Dashboard: "Needs action" queue plus a one-line count strip. No row of
  identical KPI cards.
- Status: colored left edge and a small dot, not heavy pills.
- Login: plain, centered, left-aligned form. No gradients.
- Text is left-aligned. Numbers are right-aligned in tables.
- Terminal panels (script, sync log, JSON viewer): `#11151C` ground,
  JetBrains Mono.
- Danger zone:
  - Actions are list rows with a red left edge, not large cards.
  - Confirmations state exactly what is deleted and how many records.
  - Reset keeps the typed `RESET` confirmation.

### Responsive

Tailwind v4, mobile-first.

- Write the 375px layout as the base. Add `sm:`, `md:`, `lg:`, `xl:` only to
  enhance for wider screens. `sm:` means "640px and up", not "mobile".
- Use the default breakpoints (sm 640, md 768, lg 1024, xl 1280, 2xl 1536) and
  the project `xs` (480). Add new breakpoints only in `@theme` in
  `packages/ui/src/styles/globals.css` with `--breakpoint-*`.
- Use `max-*` only to limit a style to small screens. Avoid `md:max-xl:` ranges
  unless there is no simpler way. Do not repeat `min-[..px]` or `max-[..px]`;
  if you need one, add a short comment.
- Shared components in `packages/ui` that sit in containers of different widths
  (data table toolbars, cards) use container queries (`@container`, `@md:`)
  instead of viewport breakpoints.
- Tables switch from table to card list at `md` (768px). A dense table that
  must stay a table scrolls horizontally inside its own container only.
- Do not set fixed pixel widths on text. Use `max-w-prose`, `rem`, or `%`.
- Check both themes at each width listed in the Quality floor.

### Motion

- No motion on page load.
- Animate only in response to user actions (copy confirmation, status
  change).
- Respect `prefers-reduced-motion`.

### Avoid

- All-caps tracked labels
- Numbered markers where there is no real sequence
- Gradient washes
- One radius and one shadow on everything
- `#F4F1EA` plus terracotta
- Near-black ground with a neon accent
- Legacy classes: `slate-*`, `rose-*`, `emerald-*`, `rounded-xl`,
  `rounded-2xl`

### Writing

- Sentence case, active voice, plain verbs ("Copy script", "Mark
  completed").
- Errors say what happened and how to fix it.
- Use the same name for an action across the whole flow.

## Quality floor

A change is not done until all of these hold:

- Responsive at 375px, 768px, 1024px and 1280px. No page-level horizontal
  scroll at any of them.
- Visible keyboard focus on every interactive element.
- AA contrast (4.5:1 for text) in both light and dark themes.
- Light and dark themes both checked.
- The main user loop still works end to end.