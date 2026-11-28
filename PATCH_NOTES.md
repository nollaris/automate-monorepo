# Patch Notes & Release Review (`automate-monorepo@v0.2.0..HEAD`)

## Part 1: Review Summary (Dev Team)

- **Range:** `automate-monorepo@v0.2.0..HEAD`
- **Total Commits:** 8 (non-merge)
- **Contributors:** 1 (`nollaris`)

### Issues Found

- **High (`9361e44`):** Severe commit message/diff mismatch and deleted generated API schema. The commit is titled *"Refactor code structure for improved readability and maintainability"*, but actually implements the entire Log Retention feature (database table `log_retention_settings`, `log_cleanup_scheduler` background service, `/settings/log-retention` endpoints, UI `LogRetentionCard`), adds `**/schema.d.ts` to `.gitignore`, and deletes `packages/api-client/src/schema.d.ts` (2,982 lines). Builds or typechecks that do not run `generate:client` beforehand will fail.
- **Medium (`9361e44`):** Auto-cleanup is enabled by default on startup (`auto_clear_enabled = TRUE` in `public.log_retention_settings`, started in FastAPI `lifespan`), which will automatically prune audit logs (>90 days or >50,000 rows), sync history (>30 days or >1,000 rows), and sessions (>7 days) once deployed. Additionally, `reset_database` in `apps/api/app/seed.py` was not updated to drop `log_retention_settings` (unlike `auto_sync_settings` in `b80b0f2`).
- **Medium (`b80b0f2`):** Request detail UI routes changed from `/requests/[ref_no]` to `/requests/[id]` (preferring numeric `record.id`). Backend `_request_lookup_clause` still accepts both numeric IDs and `ref_no`, assuming no `ref_no` is purely numeric.
- **Low (`a2700a4`):** Commit message only mentions adding tests, but the diff also modifies production login validation in `apps/api/app/services/automate_sync_service.py` (OIDC completion and post-login page checks).
- **Low (`b80b0f2`):** Duplicate `from .db.auto_sync import (...)` block in `apps/api/app/database.py`.
- **Low (`9361e44`):** Typo in `.prettierignore` (`.venv.next` joined on one line instead of `.venv` and `.next`).

### Recommendations Before Release

1. Verify that CI and Docker build pipelines run `generate:client` (`openapi-typescript`) before `check-types` or `build`, since `packages/api-client/src/schema.d.ts` is now gitignored.
2. Confirm with admins/ops that having `auto_clear_enabled = TRUE` by default in `log_retention_settings` is desired before rolling out to production.
3. Clean up the duplicate import in `apps/api/app/database.py`, fix `.venv.next` in `.prettierignore`, and add `DROP TABLE IF EXISTS log_retention_settings CASCADE` to `reset_database` in `apps/api/app/seed.py`.

---

## Part 2: Patch Notes (Users & Admins)

## Unreleased (since automate-monorepo@v0.2.0) — 2026-11-28

> TL;DR: Adds scheduled portal auto-sync and automated log/session retention cleanup, hardens portal login failure detection, and removes legacy browser user caching.

### Features
- Add scheduled auto-sync settings, encrypted portal credential storage, and manual sync trigger in the Sync page (`b80b0f2`)
- Add configurable audit log, sync history, and session retention limits with automatic background cleanup (`9361e44`)

### Fixes
- Reject failed Automate portal logins when the OIDC callback does not complete or the session remains on the login page (`a2700a4`)

### Security
- Stop storing user profile objects in browser `localStorage` and encrypt saved auto-sync portal passwords at rest with Fernet (`b80b0f2`)

### Improvements
- Route request detail pages by numeric request ID while preserving `ref_no` lookup compatibility (`b80b0f2`)
- Include active user session count in database statistics (`9361e44`)

### Maintenance
- Move web API barrel exports to `apps/web/lib/api/index.ts` and remove unused `use-mobile.ts` hook (`f54d676`, `1628d82`)
- Add `AutomateSession` login unit tests and auto-sync/log-retention API tests (`a2700a4`, `b80b0f2`, `9361e44`)
- Standardize code formatting across web and UI packages, add Turbo `format`/`format:check` tasks, and update ignore files (`df605fa`, `9361e44`)
- Add the `release-notes` Agent Skill (`fad635e`, `75763af`)

### Upgrade Notes
- New tables `auto_sync_settings` and `log_retention_settings` are created automatically on API startup (`b80b0f2`, `9361e44`)
- Automatic log and session cleanup is enabled by default (90-day audit retention, 30-day sync retention, 7-day session retention); review settings in the admin UI after deploying (`9361e44`)
- Ensure build pipelines run `@repo/api-client` `generate:client` before type-checking or building, as `schema.d.ts` is no longer committed (`9361e44`)
