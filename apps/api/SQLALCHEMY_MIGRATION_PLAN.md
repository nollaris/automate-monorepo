# SQLAlchemy 2.0 Async ORM + asyncpg + Alembic Migration Plan

## 1. Objective

Completely replace Psycopg (`psycopg` v3 and `psycopg-pool`) inside `apps/api` with:

- **SQLAlchemy 2.0** Async ORM (`create_async_engine`, `async_sessionmaker`, `DeclarativeBase`, `Mapped`, `mapped_column`, `relationship`)
- **asyncpg** PostgreSQL driver (`postgresql+asyncpg://`)
- **Alembic** async migration environment (`alembic/`)
- **Pydantic v2** (existing schemas preserved)

Psycopg is completely removed from application code, dependencies, lockfiles, tests, and documentation.

### AGENTS.md Conflict Note

`AGENTS.md` §5.2 states that schema changes go through `app/db/migrations.py` without Alembic. The user's explicit request mandates SQLAlchemy 2.0 Async ORM, `asyncpg`, and **Alembic** with complete Psycopg removal. Per `AGENTS.md` ("prioritize explicit user requirements"), this migration follows the user's explicit requirement. `app/db/migrations.py` is retained (migrated to async SQLAlchemy) for idempotent startup initialization when `RUN_DB_MIGRATIONS=true`, while Alembic (`alembic/`) is configured as the canonical schema migration tool.

---

## 2. Inventory of Existing Psycopg Usage

### Direct Imports (`import psycopg` / `from psycopg`)
| File | Usage |
|---|---|
| `app/db/connection.py` | `ConnectionPool`, `dict_row`, `psycopg.Connection`, `pg_notify`, advisory lock key |
| `app/db/hospitals.py` | `psycopg.Cursor` typing, `psycopg.errors.UniqueViolation` |
| `app/db/requests.py` | `psycopg.Cursor` typing |
| `app/db/request_queries.py` | `psycopg.Cursor` typing |
| `app/db/users.py` | `psycopg.Cursor` typing |
| `app/db/urgent/hydration.py` | `psycopg.Cursor` typing |
| `app/db/urgent/matching.py` | `psycopg.Cursor` typing |
| `app/queue/sync_queue.py` | `psycopg.Cursor` typing, `psycopg.errors.UniqueViolation` |
| `app/core/error_handlers.py` | `psycopg.Error` FastAPI exception handler |
| `app/worker.py` | `psycopg.connect(..., autocommit=True)` for `LISTEN sync_jobs` / `LISTEN settings_updated` |
| `tests/conftest.py` | `psycopg.connect` connectivity check |
| `tests/integration/test_database_domains.py` | `psycopg.connect` direct schema check |
| `tests/unit/test_error_handling.py` | `psycopg.OperationalError` handler test |
| `tests/test_sync_queue.py` | `psycopg.errors.UniqueViolation` assertion |

### Indirect Usage (via `get_db_connection` / `close_db_pools`)
- `app/db/migrations.py`, `app/db/audit.py`, `app/db/auth.py`, `app/db/auto_sync.py`, `app/db/log_retention.py`, `app/db/sync.py`, `app/db/urgent/crud.py`, `app/db/urgent/passwords.py`, `app/seed.py`, `app/main.py`, `app/database.py`, `app/services/base_scheduler.py`, `scripts/rotate_encryption_keys.py`
- `tests/test_main.py`, `tests/test_requests.py`, `tests/test_settings.py`, `tests/test_urgent.py`, `tests/unit/test_schedulers.py`

### Dependencies Removed
- `psycopg[binary]>=3.2.0`
- `psycopg-pool>=3.2.0`

### Dependencies Added
- `sqlalchemy[asyncio]>=2.0.36`
- `asyncpg>=0.30.0`
- `alembic>=1.14.0`
- `pytest-asyncio>=0.25.0` (dev group)

---

## 3. PostgreSQL Schema Assessment (Preserved 1:1)

All existing database objects in `public` are preserved without redesign:

### Tables (22)
1. `hospitals` — `id` (IDENTITY ALWAYS), `code`, `name_th`, `name_en`, `hospital_group`, `name_patterns` (`TEXT[]`), `ref_no_patterns` (`TEXT[]`), `is_active`, `created_at`, `updated_at`
2. `account_types` — `id` (IDENTITY ALWAYS), `code`, `name_th`, `name_en`, `sort_order` (`SMALLINT`), `is_active`, `created_at`, `updated_at`
3. `system_users` — `id` (IDENTITY ALWAYS), `username`, `password_hash`, `full_name`, `role`, `must_change_password`, `is_active`, `created_at`, `updated_at`
4. `user_requests` — `id` (`BIGINT` IDENTITY ALWAYS), `ref_no`, `req_type`, `name_th`, `name_en`, `employee_id`, `citizen_id`, `citizen_id_hash` (`CHAR(64)`), `citizen_id_last4` (`CHAR(4)`), `position`, `department_affil`, `division`, `department`, `additional_info`, `submitter_name_th`, `submitter_name_en`, `submitter_employee_id`, `proxy_parse_warning`, `manually_edited_fields` (`TEXT[]`), `status`, `completed_by` (FK → `system_users`), `completed_at`, `auto_closed`, `auto_closed_at`, `auto_closed_reason`, `created_at`, `updated_at`
5. `request_hospitals` — M:N junction (`user_requests` ↔ `hospitals`)
6. `request_accounts` — M:N junction (`user_requests` ↔ `account_types`)
7. `request_status_history` — status transition log populated by trigger
8. `user_sessions` — `UUID` PK (`gen_random_uuid()`), `user_id`, `device_info`, `status`, `created_at`, `expires_at`, `revoked_at`
9. `refresh_tokens` — `BIGINT` IDENTITY ALWAYS, `session_id` (UUID FK), `token_hash` (`CHAR(64)`), `replaced_by_token_id` (self-FK)
10. `audit_logs` — `BIGINT` IDENTITY ALWAYS, `"timestamp"`, `user_id`, `username`, `role`, `action`, `target_type`, `target_id`, `details` (`JSONB`), `status`
11. `sync_history` — `UUID` PK (`gen_random_uuid()`), queue metadata, `result` (`JSONB`), `logs`, partial unique indexes (`uq_sync_history_single_running`, `uq_sync_history_auto_active`)
12. `sync_job_logs` — composite PK `(job_id, seq)`, FK → `sync_history`
13. `request_audit_trails` — portal audit trails per request
14. `user_hospitals` — M:N junction (`system_users` ↔ `hospitals`)
15. `request_assignees` — M:N junction (`user_requests` ↔ `system_users`)
16. `auto_sync_settings` — singleton (`id = 1`) schedule & encrypted portal credentials
17. `log_retention_settings` — singleton (`id = 1`) retention limits & `last_clear_summary` (`JSONB`)
18. `urgent_requests` — `BIGINT` IDENTITY ALWAYS, `password_ciphertext` (`BYTEA`), PDF metadata, matching state
19. `urgent_request_hospitals` — M:N junction (`urgent_requests` ↔ `hospitals`)
20. `urgent_request_accounts` — M:N junction (`urgent_requests` ↔ `account_types`)
21. `urgent_request_assignees` — M:N junction (`urgent_requests` ↔ `system_users`)
22. `urgent_match_links` — match candidates/confirmed/rejected/unlinked with partial unique indexes

### Extensions, Functions & Triggers
- Extension: `pg_trgm` (created with savepoint guard for non-superusers)
- PL/pgSQL functions (3):
  - `public.fn_set_updated_at()`
  - `public.fn_handle_request_status_change()`
  - `public.fn_log_request_status_history()` (reads `app.current_user_id` and `app.current_username` via `set_config(..., TRUE)`)
- Triggers (11): `trg_hospitals_updated_at`, `trg_account_types_updated_at`, `trg_system_users_updated_at`, `trg_user_requests_updated_at`, `trg_request_accounts_updated_at`, `trg_user_requests_before_status`, `trg_user_requests_after_status_history`, `trg_auto_sync_settings_updated_at`, `trg_log_retention_settings_updated_at`, `trg_urgent_requests_updated_at`, `trg_urgent_request_accounts_updated_at`

### Master Seeds
- `account_types`: `AD`, `EMAIL`, `EXT_WEB_APP`, `INTERNET`, `VPN`
- `hospitals`: 12 initial hospital rows seeded with `OVERRIDING SYSTEM VALUE` + sequence `setval`

---

## 4. Target Architecture

- **`app/db/base.py`**: `Base(AsyncAttrs, DeclarativeBase)` with PostgreSQL naming conventions and `schema="public"`.
- **`app/db/engine.py`**: Centralized loop-safe `AsyncEngine` registry (`create_async_engine` with `postgresql+asyncpg://`, `pool_pre_ping=True`, `pool_size`, `max_overflow`, `pool_recycle`, `pool_timeout`, `echo`), `async_sessionmaker(expire_on_commit=False, autoflush=False)`, `get_db_session()` FastAPI dependency, `get_session_context()` context manager, `dispose_engines()`, `notify_settings_updated()`, `is_unique_violation()`, `normalize_row()`, and async `init_db()` / `ensure_db_initialized()` under `asyncio.Lock` + `pg_advisory_xact_lock`.
- **`app/db/models/`**: Typed SQLAlchemy 2.0 ORM models for all 22 tables.
- **`alembic/`**: Async Alembic environment (`env.py` with `async_engine_from_config` + `pool.NullPool`) and baseline migration `0001_initial_schema.py`.
- **PostgreSQL-specific replacements**:
  - `psycopg.connect(..., autocommit=True)` LISTEN in `app/worker.py` → native `asyncpg.connect()` with `add_listener("sync_jobs", ...)` and `add_listener("settings_updated", ...)`.
  - `psycopg.errors.UniqueViolation` → `sqlalchemy.exc.IntegrityError` inspected via `is_unique_violation()` (SQLSTATE `23505`).
  - `psycopg.Error` handler → `sqlalchemy.exc.SQLAlchemyError` + `asyncpg.PostgresError` handlers returning `DatabaseOperationError()` without leaking internals.
  - `set_config('app.current_user_id', ..., TRUE)` and `set_config('app.current_username', ..., TRUE)` preserved in-transaction via SQLAlchemy `text()`.
  - `FOR UPDATE SKIP LOCKED` and `NOTIFY sync_jobs` preserved in `app/queue/sync_queue.py`.
- **Thread-to-Async Bridge**: `AutomateSyncService` runs blocking `httpx` scraping in a dedicated worker thread and dispatches DB operations safely onto the worker's event loop via `asyncio.run_coroutine_threadsafe(..., self._loop).result()` (falling back to `asyncio.run()` when invoked standalone).
