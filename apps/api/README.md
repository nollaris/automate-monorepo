# FastAPI API Service

FastAPI backend service managed with `uv`, using **SQLAlchemy 2.0 Async ORM**, **asyncpg**, **Alembic**, and **Pydantic v2**.

## Architecture

- **Engine & Session (`app/db/engine.py`)**: Centralized loop-safe `create_async_engine()` registry using the `postgresql+asyncpg://` driver (`pool_pre_ping=True`, configurable pool sizing/timeouts/recycling) and `async_sessionmaker(expire_on_commit=False, autoflush=False)`.
  - Use `get_db_session()` as a FastAPI dependency for one `AsyncSession` per request.
  - Use `get_session_context()` for independent units of work (services, workers, scripts) with automatic rollback on failure.
  - `dispose_engines()` cleanly shuts down all engines in FastAPI lifespan, worker shutdown, and CLI scripts.
- **Declarative Base (`app/db/base.py`)**: `Base(AsyncAttrs, DeclarativeBase)` in the `public` schema with PostgreSQL naming conventions.
- **ORM Models (`app/db/models/`)**: Typed SQLAlchemy 2.0 models (`Mapped`, `mapped_column`, `relationship`) covering all 22 tables:
  - `master.py`: `Hospital`, `AccountType`, `SystemUser`, `UserHospital`
  - `requests.py`: `UserRequest`, `RequestHospital`, `RequestAccount`, `RequestStatusHistory`, `RequestAuditTrail`, `RequestAssignee`
  - `auth.py`: `UserSession`, `RefreshToken`
  - `audit.py`: `AuditLog`
  - `sync.py`: `SyncHistory`, `SyncJobLog`, `AutoSyncSettings`, `LogRetentionSettings`
  - `urgent.py`: `UrgentRequest`, `UrgentRequestHospital`, `UrgentRequestAccount`, `UrgentRequestAssignee`, `UrgentMatchLink`
- **Database Modules (`app/db/*.py`) & Durable Queue (`app/queue/sync_queue.py`)**: Async data-access layer using SQLAlchemy 2.0 ORM, PostgreSQL dialect helpers (`pg_insert` upserts), and parameterized `text()` SQL (`:named` parameters).
- **Services (`app/services/*.py`) & Routers (`app/routers/*.py`)**: All DB-accessing endpoints and service operations are `async def`. `app/worker.py` uses native `asyncpg` `LISTEN`/`NOTIFY` for `sync_jobs` and `settings_updated`.
- **Error Handling (`app/core/error_handlers.py`)**: Catches `sqlalchemy.exc.SQLAlchemyError` and `asyncpg.PostgresError`, returning the standard envelope without leaking SQL or DSN details.

## Configuration

Existing environment variables remain supported; URLs using `postgresql://` or `postgres://` are normalized automatically to `postgresql+asyncpg://`:

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | built from parts | PostgreSQL connection URL (`postgresql+asyncpg://...` or `postgresql://...`) |
| `DATABASE_HOST` | `localhost` | PostgreSQL host |
| `DATABASE_PORT` | `5432` | PostgreSQL port |
| `DATABASE_USER` | `automate` | PostgreSQL user |
| `DATABASE_PASSWORD` | required (unless `DATABASE_URL` set) | PostgreSQL password |
| `DATABASE_NAME` | `automate` | PostgreSQL database name |
| `DB_POOL_MIN_SIZE` | `1` | SQLAlchemy `pool_size` |
| `DB_POOL_MAX_SIZE` | `10` | Total cap (`max_overflow = max(0, max - min)`) |
| `DB_POOL_TIMEOUT` | `30` | Pool checkout timeout (seconds) |
| `DB_POOL_RECYCLE` | `1800` | Connection recycle age (seconds) |
| `DB_ECHO` | `false` | Log SQL statements |
| `RUN_DB_MIGRATIONS` | `true` | Run idempotent startup DDL under advisory lock |

## Alembic Migrations

Alembic is configured in `alembic.ini` and `alembic/env.py` (async `async_engine_from_config` with `NullPool` and `target_metadata = Base.metadata`).

```bash
cd apps/api

# Fresh database: apply baseline schema (22 tables, functions, triggers, master seeds)
uv run --frozen alembic upgrade head

# Existing database with matching schema: record baseline without modifying data
uv run --frozen alembic stamp 0001_initial_schema

# Generate a new migration after changing ORM models
uv run --frozen alembic revision --autogenerate -m "describe change"

# Override target DSN explicitly
uv run --frozen alembic -x dsn=postgresql+asyncpg://user:pass@localhost:5432/db current
```

## Development

```bash
# Initialize .venv and install locked dependencies
pnpm --filter @repo/api setup
# or: uv sync --frozen

# Seed PostgreSQL database schema & default RBAC users
pnpm --filter @repo/api seed

# Run API server
pnpm --filter @repo/api dev

# Run background sync worker
pnpm --filter @repo/api worker
```

## Testing & Verification

```bash
cd apps/api

# Pure unit tests (no database required)
uv run --frozen pytest --noconftest tests/unit -v

# Full test suite (requires dedicated TEST_DATABASE_URL, never production)
uv run --frozen pytest

# Static checks
uv run --frozen ruff check .
uv run --frozen ruff format --check .
```
