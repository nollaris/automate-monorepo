# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
