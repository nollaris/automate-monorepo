# Implementation Plan: Migrate `apps/web` to Official shadcn/ui + TanStack Query

- **Goal:** Replace all legacy component usages (`Modal`, legacy `Alert`/`Badge`/`Button`/`Input`/`Progress` props, raw inputs/buttons), all hardcoded hex colors/styles, and remaining manual `useEffect`/`useState` API calls across `apps/web` with official shadcn/ui components (`@repo/ui/components/*`), thin app-level wrappers in `apps/web/components/*.tsx`, and TanStack Query (`useQuery`/`useMutation`), with zero edits to `packages/ui/*`, while removing Vitest/tests and 4 unused legacy files.

- **Files:**
  - `apps/web/vitest.config.ts`, `apps/web/vitest.setup.ts`, `apps/web/tests/` — **Delete** Vitest configuration and test files.
  - `apps/web/context/sidebar-context.tsx`, `apps/web/components/user-nav.tsx`, `apps/web/app/(app)/requests/_components/request-detail-modal.tsx`, `apps/web/app/(app)/sync/_components/sync-modal.tsx` — **Delete** unused legacy files.
  - `apps/web/package.json` — Remove `"test"` script and Vitest/Testing Library/jsdom devDependencies.
  - `apps/web/tsconfig.json`, `apps/web/next.config.ts` — Alias `"cn"` inside `apps/web` so `@repo/ui/components/*` resolves `import { cn } from "cn"` without touching `packages/ui/*`.
  - `apps/web/components/app-dialog.tsx`, `status-alert.tsx`, `status-badge.tsx`, `form-field.tsx`, `loading-button.tsx` — **New** thin wrappers over `@repo/ui/components/*` using semantic design tokens.
  - `apps/web/lib/query-keys.ts` — Add `userKeys`, `settingsKeys`, and `syncKeys.scopes()`.
  - `apps/web/app/(auth)/login/_components/login-form.tsx`, `apps/web/components/change-password-form.tsx`, `force-change-password-modal.tsx`, `upload-modal.tsx`, `site-header.tsx`, `apps/web/app/not-found.tsx` — Migrate auth and shared components to shadcn/ui, `useMutation`, and design tokens.
  - `apps/web/app/(app)/(root)/_components/*`, `apps/web/app/(app)/requests/*` — Migrate Dashboard and Requests (including 205 hex colors in `request-detail-view.tsx`) to shadcn/ui, wrappers, and design tokens.
  - `apps/web/app/(app)/logs/_components/*`, `users/_components/*`, `settings/_components/*`, `sync/_components/*` — Migrate Logs, Users, Settings, and Sync to shadcn/ui, TanStack Query (`useQuery`/`useMutation`), and design tokens.

- **Approach:**
  1. Create `feat/shadcn-tanstack-migration` branch and remove Vitest/tests + 4 unused legacy files.
  2. Configure `"cn"` resolution alias in `apps/web/tsconfig.json` and `apps/web/next.config.ts` without modifying `packages/ui/*`.
  3. Create the 5 reusable app-level wrappers in `apps/web/components/` and add query keys in `apps/web/lib/query-keys.ts`.
  4. Migrate Auth/Shared, Dashboard/Requests, and Logs/Users/Settings/Sync in focused commits.
  5. Verify with grep audits (`0` hex, `0` legacy classes, `0` inline styles, `0` edits in `packages/ui/*`), `pnpm --filter web lint`, `pnpm --filter web check-types`, and `pnpm --filter web build`.

- **Impact:** Routes, API contracts, RBAC, and `AuthContext` session lifecycle remain unchanged.

- **Out of scope:** Editing `packages/ui/*`, rewriting `AuthContext` to Auth.js (deferred to a separate PR), adding new npm dependencies, or modifying `AGENTS.md` / `apps/api/*`.

- **Verification:** Grep audits + `pnpm --filter web lint`, `pnpm --filter web check-types`, `pnpm --filter web build`.
