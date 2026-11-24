# Apps/API Refactor Plan

## Goal

Reduce coupling and file size in `apps/api` without changing HTTP routes, response
envelopes, authentication behavior, database behavior, or generated OpenAPI
contracts.

This is a refactor plan only. It does not include dependency cleanup or unrelated
frontend work already present in the working tree.

## Current Status

The plan is not yet executing the database or router extraction phases. The
following prerequisite renaming work is complete:

- [x] Rename `app.services.paolo_sync_service` to
      `app.services.automate_sync_service`.
- [x] Rename `PaoloSyncService` to `AutomateSyncService`.
- [x] Rename `PaoloSession` to `AutomateSession`.
- [x] Update sync router, sync job manager, CLI diagnostic script, and sync tests
      to use the new imports.
- [x] Update the refactor plan's sync module examples and references.

The hospital scope, endpoint route, CLI script filename, and test names that
contain `paolo` may remain unchanged because they describe the supported portal
scope or the existing `/api/v1/sync/paolo` compatibility endpoint. This rename
is an internal Python API/service name change; it does not change HTTP routes or
response contracts.

Verification before starting later phases:

- targeted Ruff checks pass for the renamed service, sync manager, router, tests,
  and diagnostic script
- targeted Python bytecode compilation passes
- a repository-wide API lint run currently reports an import-order issue in
  `apps/api/tests/test_db_concurrency.py`; this is pre-existing and separate
  from the service rename

No database extraction, router thinning, exception consolidation, or service
boundary extraction has been implemented yet.

## Baseline Constraints

- Preserve `/api/v1/**` endpoints and `/health` responses.
- Preserve the existing `{"success": true, "data": ...}` and
  `{"success": false, "error": ...}` envelope behavior.
- Keep `app.database` as a compatibility facade during migration so existing
  routers, tests, and scripts do not switch simultaneously.
- PostgreSQL is the only supported test database. Tests must continue to require
  `TEST_DATABASE_URL`; never fall back to `DATABASE_URL`.
- Use `ruff format`, `ruff check`, and focused pytest suites after each phase.
- Commit each phase separately. Do not mix refactoring with API behavior changes.

## Current Refactor Targets

### 1. Database module is a domain monolith

`apps/api/app/database.py` is 2,648 lines and combines:

- connection and initialization
- schema creation and migrations
- encryption and HMAC helpers
- request parsing/storage/filtering
- assignment and audit trails
- authentication and RBAC user management
- sessions and refresh tokens
- audit logs
- sync history
- database diagnostics

The seed module is also a direct database client and may be coupled as the
migration proceeds.

### 2. Routers contain infrastructure and orchestration

The routers repeat audit logging, validation, exception handling, IP extraction,
and database calls. `auth.py` and `requests.py` are especially large for route
modules. Routers should remain thin HTTP adapters.

### 3. Error handling is inconsistent

Some routes catch broad `Exception`, convert it to a 500, or expose internal
error text. Others allow domain exceptions or `ValueError` to vary between
handlers. Define explicit domain exceptions and a small central mapping policy.

### 4. Sync code needs stronger boundaries

`SyncJobManager` owns state, worker threading, service construction, audit
logging, and persistence. The router also contains one legacy streaming path
while the rest uses background jobs. Preserve both paths but isolate execution
from HTTP concerns.

### 5. Configuration initialization is global

`config.py` loads settings and immediately exports module constants. This is
simple, but makes unit testing and repeated settings changes harder. Preserve
compatibility while adding a settings-first design.

## Proposed Package Structure

Keep existing public modules temporarily. Add domain packages gradually:

```text
apps/api/app/
  core/
    config.py
    exceptions.py
  db/
    connection.py
    migrations.py
    requests.py
    users.py
    auth.py
    audit.py
    sync.py
  repositories/
    ... one repository per aggregate, if a domain boundary is large enough
  services/
    auth_service.py
    request_service.py
    sync_jobs.py
    automate_sync_service.py
  routers/
    ...
```

Do not introduce an ORM unless the migration first proves a concrete need.
Keep psycopg SQL explicit and move it with behavior-preserving tests.

## Phase 0: Characterization and safety

**Status:** Completed (`tests/test_characterization.py`, fixed stale test assertions and `request_accounts` scope filter; 76 passed, lint/format/OpenAPI diff clean).

1. Record a passing baseline for the API suite:
   - `pnpm --filter @repo/api lint`
   - `pnpm --filter @repo/api test`
2. If PostgreSQL is unavailable, run Docker Compose first and set a dedicated
   `TEST_DATABASE_URL`.
3. Add missing characterization tests before moving code:
   - duplicate or missing user behavior
   - operator request access
   - refresh-token reuse/revocation
   - request status transitions
   - sync job busy/cancel/current behavior
   - common HTTP error envelopes
4. Export the OpenAPI JSON before refactoring and compare after each phase.

Exit criteria:

- Baseline suite passes.
- A saved OpenAPI diff is empty except for intentional changes.
- No production or shared database is used by tests.

## Phase 1: Split database infrastructure

**Status:** Completed (`app/db/{connection,migrations,security}.py`; `database.py` re-exports; verified against `automate_test`).

Move infrastructure from `database.py` without changing function signatures:

1. `connection.py`
   - DSN resolution
   - connection creation
   - PostgreSQL dict-row setup
   - safe DSN logging
   - soft/hard initialization
2. `migrations.py`
   - `_init_db_locked`
   - table and index creation
   - legacy column and data migrations
   - seed dependencies
3. Keep `database.py` as a compatibility module that re-exports functions.

Do not split SQL by table if moving an entire migration requires more than one
domain module. Preserve lock and initialization semantics exactly.

Exit criteria:

- Initialization and migration tests pass.
- `database.py` contains compatibility imports, not implementation.

## Phase 2: Extract domain database modules

**Status:** Completed (`app/db/{common,requests,request_queries,users,auth,audit,sync}.py`; `database.py` is a 35-line re-export facade; verified against `automate_test`).

Move one aggregate at a time and immediately update `database.py` re-exports:

1. `db/requests.py`
   - request fetch/filter/summary
   - assignments
   - status transitions
   - audit trails
   - export helpers
2. `db/users.py`
   - user CRUD
   - hospital mappings
   - password operations
3. `db/auth.py`
   - session CRUD
   - refresh-token CRUD
   - authentication
4. `db/audit.py`
   - audit log CRUD
5. `db/sync.py`
   - sync history CRUD
   - sync stats
6. `db/security.py`
   - citizen ID encryption/HMAC
   - text normalization helpers

Use re-exports instead of changing every call site in one commit. Remove domain
implementation from `database.py` only after each module has direct tests.

Exit criteria:

- Domain modules are below approximately 500 lines each where practical.
- Existing `db.<function>` imports remain compatible.
- No SQL behavior changed.

## Phase 3: Add domain exceptions and central error handling

**Status:** Completed (`app/core/{exceptions,error_handlers}.py`, `app/main.py`, routers, `tests/test_error_handling.py`; verified against `automate_test`).

Create explicit exceptions in `core/exceptions.py`, such as:

- `NotFoundError`
- `ConflictError`
- `ValidationError`
- `AuthenticationError`
- `AuthorizationError`
- `ExternalServiceError`
- `DatabaseOperationError`

Add FastAPI exception handlers that produce the existing envelope:

- 400/404/409 domain validation or state conflicts
- 401 authentication
- 403 authorization
- 422 request validation
- 502 external sync failures
- 500 unexpected database/server failures

Only catch exceptions in routers if a route has additional behavior such as audit
logging or cleanup. Do not leak raw exception text or duplicate broad catch
blocks.

Exit criteria:

- Representative routes no longer contain broad `Exception` handlers.
- Existing HTTP status codes and error codes are preserved.
- Internal database exceptions are not exposed in responses.

## Phase 4: Thin routers and extract HTTP-independent services

**Status:** Implemented (`app/services/{auth_service,request_service,sync_service}.py`, thinned `app/routers/{auth,requests,sync}.py`, added `tests/test_services_unit.py`).

Create service functions for operations that have more than CRUD/database work:

1. `auth_service.py`
   - login and token creation
   - refresh rotation and reuse detection
   - logout/session revocation
   - password changes
   - user response mapping
2. `request_service.py`
   - operator assignment rules
   - username candidate generation
   - request access checks
   - status updates and auditing
3. `sync_service.py` or an interface around `SyncJobManager`
   - job start/cancel/history
   - audit persistence
   - thread/service lifecycle

Routers should primarily:

- define routes and response models
- validate Pydantic payloads
- call dependencies/services
- map the client IP and actor context

Keep route names and prefixes unchanged.

Exit criteria:

- `auth.py` and `requests.py` are below roughly 200 lines each where practical.
- Pure auth/request/sync rules have direct unit tests.
- Route tests continue to pass unchanged.

## Phase 5: Refactor sync execution

**Status:** Completed (`SyncJobStatus` enum, `AutomateSyncService.run_sync_events`, bounded event queue, observable persistence/audit helpers, race-safe cancellation, and `tests/test_sync_job_manager.py`).

Preserve single-job behavior and all `SyncJob.to_dict()` fields.

1. Introduce explicit sync lifecycle enums instead of free-form status strings.
2. Move credential handling and browser worker exceptions behind a service API.
3. Replace silent persistence catch blocks with:
   - structured logging
   - explicit best-effort audit helper
   - no user-visible success-shaped failure
4. Add a bounded queue or status publication interface; do not expose
   `AutomateSyncService._run_sync_worker` through the manager as-is.
5. Keep legacy `/api/v1/sync/paolo` SSE as a compatibility endpoint. Its
   implementation can delegate to the same sync service once job semantics are
   stable.

Exit criteria:

- Cancellation leaves no stale `_active_id` or `_active_service`.
- Persistence failures are observable in logs.
- Sync route schemas remain compatible.

## Phase 6: Refactor configuration and application startup

**Status:** Completed (`app/core/config.py`, `app/config.py` facade, `create_app` composition in `app/main.py`, and `tests/test_app_startup.py`).

1. Move settings loading to `core/config.py`.
2. Keep `app.config.settings` and module constants as compatibility exports.
3. Separate app construction from environment loading:
   - `create_app(settings=None)`
   - `lifespan`
   - middleware registration
   - exception registration
   - router registration
4. Ensure test imports do not validate the production database settings twice.

Exit criteria:

- `main.py` is primarily composition.
- One settings instance is used consistently.
- Repeated app construction in tests remains deterministic.

## Phase 7: Test organization

**Status:** Completed (`tests/unit/`, `tests/integration/test_database_domains.py`, `migrated_postgres_db` & `seeded_postgres_db` fixtures in `tests/conftest.py`).

Split tests around boundaries rather than only by route:

- `tests/unit/test_auth_service.py`
- `tests/unit/test_request_service.py`
- `tests/unit/test_sync_job_manager.py`
- `tests/integration/test_*_routes.py`
- `tests/integration/test_database_domains.py`

Keep PostgreSQL isolation in `conftest.py`, but add separate test database
fixtures for module migrations and seed data.

Each refactor phase should include:

- existing route tests
- at least one direct test for extracted code
- lint/format verification
- OpenAPI export and diff

## Validation Matrix

Run in this order after each phase:

1. `pnpm --filter @repo/api lint`
2. Focused pytest file(s) for the moved or affected domain
3. `pnpm --filter @repo/api test`
4. `pnpm --filter @repo/api export:openapi`
5. Diff `apps/api/openapi.json` against the baseline

Additional checks:

- no new `.env` or secret values in the diff
- no broad runtime SQL behavior changes
- no generated `.venv`, cache, or test artifacts committed

## Commit Plan

Use short-lived commits by logical slice:

1. `refactor(api): rename Paolo sync implementation to Automate`
2. `test: add API characterization coverage`
3. `refactor(api): extract database connection and migrations`
4. `refactor(api): move request database operations`
5. `refactor(api): move user and authentication database operations`
6. `refactor(api): move audit and sync database operations`
7. `refactor(api): centralize API domain exceptions`
8. `refactor(api): extract auth and request services`
9. `refactor(api): separate sync job lifecycle concerns`
10. `refactor(api): compose application settings and startup`

Do not combine behavior fixes discovered during migration into the refactor
commits. Create separate fix commits or issues.

## Success Criteria

- `database.py` is an implementation-free compatibility facade or is removed
  only after all imports are migrated.
- Each router is primarily HTTP composition and is generally below 250 lines.
- Domain database modules are independently testable.
- Broad `Exception` catches are removed except where a deliberate, documented
  boundary requires cleanup.
- Existing API URLs, response shapes, and authorization behavior remain stable.
- OpenAPI output remains unchanged unless a separate contract change is approved.
- Sync credentials never enter job state or API response objects.
