# Web App Component Migration Implementation Plan

## Goal

Move route-specific and route-owned code out of the web application's global
`components`, `context`, `hooks`, `lib`, and `types` folders and into the
appropriate Next.js App Router private folders:

- `_components` for files owned by one route or route segment
- `_lib` for route-local utilities, schemas, and transformations
- `_components` or `_lib` under dynamic route segments for dynamic-route-owned code

Keep only genuinely cross-route infrastructure in global locations or move
generic UI primitives into `packages/ui`.

This plan does not change application behavior or framework dependencies.

## Migration boundaries

### App-wide infrastructure

The following files are shared across route groups or wrap the entire application:

- `apps/web/app/layout.tsx`
- `apps/web/app/(app)/layout.tsx`
- `apps/web/app/(app)/_components/app-shell.tsx`

Move app-wide infrastructure to one of these owners:

- `apps/web/app/_components/`
- `apps/web/app/_lib/`
- `apps/web/app/(app)/_components/`

Recommended app-wide moves:

| Current file | Destination |
| --- | --- |
| `apps/web/components/provider.tsx` | `apps/web/app/_components/provider.tsx` |
| `apps/web/components/global-loading-bar.tsx` | `apps/web/app/_components/global-loading-bar.tsx` |
| `apps/web/context/auth-context.tsx` | `apps/web/app/_lib/auth-context.tsx` |

The app shell and authenticated-layout UI remain under
`apps/web/app/(app)/_components/`:

- `app-shell.tsx`
- `app-sidebar.tsx`
- `nav-main.tsx`
- `nav-user.tsx`
- `team-switcher.tsx`
- `site-header.tsx`
- `theme-toggle.tsx`
- `force-change-password-modal.tsx`
- `change-password-form.tsx`

### Shared API and application utilities

Keep these at `apps/web/lib/` only when at least two unrelated route areas use
them:

- `api.ts`
- `query-keys.ts`
- shared schemas
- cross-route password or username policy

Move utilities to a route `_lib` when only one route uses them.

### Generic components

Before migration, use this default ownership:

- Move route-specific components into route `_components`.
- Keep a component global only when it is used by at least two route areas.
- Move reusable design primitives into `packages/ui`.

Initial global candidates:

| File | Candidate owner |
| --- | --- |
| `app-dialog.tsx` | `packages/ui` or global only if app-specific |
| `form-field.tsx` | `packages/ui` or global only if app-specific |
| `loading-button.tsx` | global `components` until narrowed |
| `status-alert.tsx` | global `components` until narrowed |
| `status-badge.tsx` | global `components` until narrowed |

Do not migrate generic components solely for file-count purposes. Preserve
existing package/UI conventions and avoid introducing new circular imports.

## Route inventory

### Authentication routes

Destination:

- `apps/web/app/(auth)/login/_components/login-form.tsx`
- `apps/web/app/(auth)/login/_lib/` for login-only schemas or helpers

Actions:

- Keep the login page and login form colocated with the login route.
- Remove the `/change-password` page wrapper if it only redirects to settings.
- Move change-password UI to the authenticated app shell or settings route.

### Dashboard route

Destination:

- `apps/web/app/(app)/(root)/_components/`

Keep all existing dashboard components in this folder.

Move dashboard-only helpers to
`apps/web/app/(app)/(root)/_lib/` only if a helper is extracted during
migration. Do not create empty `_lib` directories.

### Requests route

Destination:

- `apps/web/app/(app)/requests/_components/`

Move:

- `requests-view.tsx`
- `requests-table.tsx`
- `columns.tsx`
- `status-confirm-modal.tsx`
- `upload-modal.tsx`

Destination for dynamic request details:

- `apps/web/app/(app)/requests/[ref_no]/_components/request-detail-view.tsx`
- `apps/web/app/(app)/requests/[ref_no]/_lib/` for route-only logic extracted
  from the detail view

Move request-only utilities from `lib/` only when ownership analysis confirms
they are not reused elsewhere:

- `adscript.ts`
- `username.ts`

### Users route

Destination:

- `apps/web/app/(app)/users/_components/`

Move:

- `users-view.tsx`
- `columns.tsx`
- `user-form-modal.tsx`
- `reset-password-modal.tsx`

Destination:

- `apps/web/app/(app)/users/new/_components/create-user-view.tsx`
- `apps/web/app/(app)/users/_lib/` for user-only schemas and helpers

Existing schema/password decisions:

- Keep `lib/schemas/user.ts` global if it is used by both users and create-user.
- Move it to `users/_lib/` if no route outside users consumes it.
- Keep password generation global if it is also used by settings or request
  detail flows.

### Logs route

Destination:

- `apps/web/app/(app)/logs/_components/`

Move:

- `logs-data-table.tsx`
- `logs-header.tsx`
- `columns.tsx`

Destination:

- `apps/web/app/(app)/logs/[id]/_components/log-detail-view.tsx`
- `apps/web/app/(app)/logs/[id]/_lib/` for detail-only helpers if extracted

### Sync route

Destination:

- `apps/web/app/(app)/sync/_components/`
- `apps/web/app/(app)/sync/_lib/` for sync-only schema or formatting helpers

Move all sync-specific components already under `sync/_components`.

### Settings route

Destination:

- `apps/web/app/(app)/settings/_components/settings-view.tsx`
- `apps/web/app/(app)/settings/_lib/` for settings-only helpers or schemas

Keep `ChangePasswordForm` in the authenticated app shell or settings route unless
it is genuinely reused by another route.

## Implementation sequence

### 1. Establish migration baseline

1. Save or commit the existing Next.js upgrade work if it belongs to the same
   working tree.
2. Run and record the baseline web checks:
   - `pnpm --filter @repo/web check-types`
   - `pnpm --filter @repo/web lint`
   - `pnpm --filter @repo/web build`
3. Record the migration-only git diff separately from pre-existing upgrade or
   cleanup work.

Do not alter the existing Next.js upgrade changes in this migration.

### 2. Move the authentication route

1. Create `app/(auth)/login/_lib/` only if login-only code is extracted.
2. Move or retain login components under `login/_components`.
3. Replace imports from `@/components/...` and `@/lib/...` with route-local
   imports where ownership is local.
4. Remove the `/change-password` page wrapper if no behavior beyond redirect
   remains.
5. Run type-check and lint.

Atomic commit:

- `refactor(web): move login route components`

### 3. Move authenticated app-shell components

1. Move shell, navigation, theme, sidebar, and password-modal components into
   `app/(app)/_components/`.
2. Move `AuthProvider` to `app/_lib/auth-context.tsx`.
3. Move providers/loading infrastructure to `app/_components/`.
4. Update layout imports and verify imports are not circular.
5. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate authenticated app shell`

### 4. Move dashboard components

1. Move dashboard-specific components into
   `app/(app)/(root)/_components/`.
2. Replace route page imports.
3. Extract shared dashboard helpers only when a helper is used by multiple
   dashboard components.
4. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate dashboard components`

### 5. Move requests components

1. Move route list and table components into `requests/_components/`.
2. Move detail view into `requests/[ref_no]/_components/`.
3. Move route-only helpers to the nearest `_lib`.
4. Update dynamic-route imports.
5. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate requests route components`

### 6. Move users components

1. Move list and modal components into `users/_components/`.
2. Move create-user view into `users/new/_components/`.
3. Move or retain user validation code under the users `_lib`.
4. Update route and modal imports.
5. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate users route components`

### 7. Move logs components

1. Move list-table components into `logs/_components/`.
2. Move detail view into `logs/[id]/_components/`.
3. Update imports and route references.
4. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate logs route components`

### 8. Move sync and settings components

1. Move sync components into `sync/_components/`.
2. Move sync-only schema/helpers into `sync/_lib/`.
3. Move settings view into `settings/_components/`.
4. Extract settings-only helpers where ownership is clear.
5. Run type-check and lint.

Atomic commit:

- `refactor(web): colocate sync and settings components`

### 9. Remove obsolete global folders

Only remove a global folder after confirming it has no remaining imports or
files.

1. Search for `@/components/`, `@/context/`, `@/hooks/`, `@/types/`, and
   route-specific `@/lib/` imports.
2. Remove only files and folders left empty by the migration.
3. Remove the redundant change-password wrapper, if still present.
4. Run a final type-check, lint, and production build.

Atomic commit:

- `refactor(web): remove obsolete global component folders`

## Import conventions

- Prefer relative imports within the same route segment.
- For cross-segment app imports, use `@/...` only for stable app-wide modules.
- Do not introduce deep imports from another route segment.
- Do not import private `_lib` or `_components` folders outside their owning
  route tree.
- Keep API clients and React Query keys in app-wide `lib/` until a route truly
  owns them.

## Verification gates

Run after each route move:

```powershell
pnpm --filter @repo/web check-types
pnpm --filter @repo/web lint
```

Run after the complete migration:

```powershell
pnpm --filter @repo/web check-types
pnpm --filter @repo/web lint
pnpm --filter @repo/web build
pnpm --filter @repo/web format:check
```

Search gates:

```powershell
rg '@/(components|context|hooks|types)/' apps/web
rg 'from ["'']\./\.\./\.\./(components|context|hooks|types)' apps/web/app
```

No migration-specific search match should remain. The presence of a global
`lib/` import is acceptable only for app-wide modules.

## Functional smoke tests

Verify the following after migration:

- Login renders and authenticates.
- Protected routes redirect without authentication.
- App sidebar, navigation, theme toggle, and force-password modal render.
- Dashboard cards and charts render.
- Requests list, filters, upload, status confirmation, and detail route work.
- Dynamic request detail route resolves `[ref_no]`.
- Users list, create-user flow, password reset, and modals work.
- Logs list and dynamic log detail route work.
- Sync history and job creation work.
- Settings and change-password flows work.
- No browser console or Next.js route-resolution errors appear.

## Acceptance criteria

- Route-specific components live in the nearest route `_components` folder.
- Route-specific utilities live in the nearest route `_lib` folder.
- App-wide components live under `app/_components` or an authenticated
  layout `_components` folder.
- Shared API, schema, and query code has an explicit cross-route owner.
- Global `components`, `context`, `hooks`, and `types` folders contain no
  route-owned files.
- Obsolete wrapper and re-export files are removed.
- Dynamic route components remain colocated with their dynamic segment.
- Type-check, lint, format check, and production build pass.
- Migrated routes behave equivalently to baseline behavior.

## Rollback

- Revert only the migration commit slice that failed.
- Do not revert or amend unrelated Next.js upgrade changes or other working-tree
  modifications.
- If a route move causes a blocking import cycle or unresolved ownership, keep
  the file in its current location and document the exception before proceeding.
- Use atomic migration commits so each route can be restored independently.
