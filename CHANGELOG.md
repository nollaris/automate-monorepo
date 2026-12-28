# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Documentation

- **Phase 7 (Documentation Sync)**:
  - Updated `README.md` architecture diagram, worker run instructions, and configuration table to reflect the PostgreSQL-backed `app.worker` and `httpx` + `BeautifulSoup` sync pipeline.
  - Updated `AGENTS.md` with new layering boundaries, `packages/ui/*` & `.docker/*` protection rules, centralized config/secret rules, and corrected `.agents/plans/*_plan.md` path.

### Security

- **Phase 6 (Key Separation, DDL Lifecycle & Auto-Sync Credential Clearing)**:
  - Added dedicated `PORTAL_SECRET_KEY` and `CITIZEN_ID_KEY` in `apps/api/app/core/config.py` and `apps/api/app/db/security.py` with automatic fallback decryption to `SECRET_KEY` during rotation.
  - Added idempotent key-rotation CLI `apps/api/scripts/rotate_encryption_keys.py` (supports `--rollback`).
  - Added `RUN_DB_MIGRATIONS` setting and standalone `apps/api/app/db/migrate.py` entrypoint (`python -m app.db.migrate`) so DDL can be separated from runtime API/worker processes.
  - Added `clear_credentials` support in `AutoSyncSettingsUpdateRequest`, `db/auto_sync.py`, `settings_service.py`, and a "Clear Credentials" action in `auto-sync-card.tsx` (regenerated OpenAPI & `@repo/api-client`).

### Changed

- **Phase 5 (Centralized Config & Cross-Process Scheduler Sync)**:
  - Centralized `ADMIN_USERNAME`, `PAOLO_BASE_URL`, `PAOLO_AUTH_URL`, `PAOLO_SKIP_EXISTING`, scheduler poll intervals, and `rate_limit.py` limits into `apps/api/app/core/config.py` (`Settings`), with strict validation for `DATABASE_HOST`/`PORT`/`USER`/`NAME`.
  - Updated `.env.example` with all configurable environment variables and safe placeholders.
  - Bridged `auto_sync_scheduler.notify()` and `log_cleanup_scheduler.notify()` across API and worker processes via PostgreSQL `LISTEN/NOTIFY settings_updated`, and added a startup warning when `ENABLE_INPROCESS_SCHEDULERS=true` alongside an active worker.
- **Phase 4 (Web Shared Components & Helper Consolidation)**:
  - Moved shared components `change-password-form.tsx` and `status-confirm-modal.tsx` into `apps/web/components/` and updated all imports without touching `packages/ui/`.
  - Consolidated `sanitizeSyncLogLine` into `apps/web/lib/sync.ts` and clipboard writes into `apps/web/lib/clipboard.ts`.
- **Phase 3 (API Module Splitting & Layering)**:
  - Split `apps/api/app/services/automate_sync_service.py` into `apps/api/app/services/sync/` (`models.py`, `session.py`, `html_parser.py`, `runner.py`) with a compatibility re-export facade.
  - Split `apps/api/app/form_parser.py` into `apps/api/app/parsers/pdf_form/` (`text_utils.py`, `extractors.py`, `parser.py`) with a compatibility re-export facade.
  - Extracted `apps/api/app/services/settings_service.py` from `apps/api/app/routers/settings.py` so the router remains a thin HTTP adapter.

### Removed

- **Phase 2 (Legacy Route Removal)**:
  - Removed legacy `POST /api/v1/sync/paolo` SSE route that bypassed `sync_queue` and executed sync inside the API process (`apps/api/app/routers/sync.py`), along with its proxy timeout exception (`apps/web/app/api/[...path]/route.ts`) and obsolete test (`apps/api/tests/test_sync.py`), and regenerated OpenAPI & `@repo/api-client`.
- **Phase 1 (Dead Code & Lint Cleanup)**:
  - Removed duplicate `_extract_card_rows` definition in `apps/api/app/services/automate_sync_service.py`.
  - Removed unused `export_forms_to_csv`, CLI `__main__` block, and unused `csv`/`os` imports from `apps/api/app/form_parser.py`.
  - Removed obsolete `"playwright-report"` target from `apps/api/package.json` `clean` script.
  - Removed unused Web components and helpers: `apps/web/components/status-badge.tsx`, `apps/web/app/(app)/users/_components/user-form-modal.tsx`, `apps/web/app/(app)/(root)/_components/stats-graph.tsx`, `apps/web/app/(app)/(root)/_components/recent-logs-card.tsx`, and `generateDefaultPassword` in `apps/web/lib/password.ts`.

### Fixed

- **Phase 1 (Dead Code & Lint Cleanup)**:
  - Fixed duplicate `app.db.log_retention` import (`F811`) and sorted imports (`I001`) in `apps/api/app/database.py`.
