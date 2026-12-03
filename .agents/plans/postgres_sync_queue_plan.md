# PostgreSQL Sync Queue + Dedicated Worker Implementation Plan (Python + psycopg)

Replaces the earlier BullMQ + Redis plan. No new infrastructure: `public.sync_history` becomes the durable job queue and the single source of truth for job state.

## Goal Description

Today `SyncJobManager` (`apps/api/app/services/sync_jobs.py`) keeps job state, progress and logs in process memory and runs syncs in `threading.Thread` workers inside the FastAPI process. Consequences:

1. The API must run with `--workers 1` (see `.docker/api/Dockerfile`, `README.md`).
2. An API restart loses live job state and kills a running Playwright sync.
3. A second sync request while one is running fails with `409 Conflict` (`JobBusyError`) instead of waiting.

Target design:

- **FastAPI (`apps/api`)** becomes a stateless producer and status reader. It inserts and reads rows in `sync_history`, so it can run with `--workers > 1`.
- **A dedicated worker process** (`python -m app.worker`) claims queued rows with `FOR UPDATE SKIP LOCKED`, runs `AutomateSyncService`, heartbeats, and writes progress and logs back to Postgres.
- **Concurrency is exactly 1 globally** (one Playwright session, avoids Cloudflare rate limiting), enforced by the database, not by convention.
- New requests are **queued** (`202 Accepted`, status `queued`) instead of rejected.

## Proposed Changes

### 1. Database migration
- `apps/api/app/db/migrations.py`: Add `queued` status to `chk_sync_history_status`, add queue/worker columns (`encrypted_password`, `queued_at`, `heartbeat_at`, `worker_id`, `cancel_requested`, `step`, `progress`, `log_total`, `result`, `error`), partial unique indexes (`uq_sync_history_single_running`, `uq_sync_history_auto_active`), `ix_sync_history_queued`, and `public.sync_job_logs` table.
- `apps/api/app/db/sync.py`: Allow `queued` in `record_sync_history()`.

### 2. Queue layer (`apps/api/app/queue/`)
- `apps/api/app/queue/__init__.py`
- `apps/api/app/queue/sync_queue.py`: `enqueue()`, `get()`, `current()`, `request_cancel()`, `metrics()`, `claim_next()`, `heartbeat()`, `append_logs()`, `finish()`, `recover_stale()`.

### 3. Worker process (`apps/api/app/worker.py`)
- `python -m app.worker` entrypoint with `LISTEN sync_jobs` + 3s poll fallback, 10s heartbeat on main thread, `AutomateSyncService` in worker thread, graceful `SIGINT`/`SIGTERM` shutdown, stale job recovery (`90s`), `--healthcheck` flag, and `AutoSyncScheduler` + `LogCleanupScheduler`.

### 4. API & scheduler refactoring
- `apps/api/app/services/sync_jobs.py`: Thin facade over `app.queue.sync_queue`.
- `apps/api/app/services/auto_sync_scheduler.py`: Enqueue via `sync_queue` and swallow `DuplicateAutoJobError`.
- `apps/api/app/main.py`: Gate in-process schedulers behind `ENABLE_INPROCESS_SCHEDULERS` (default `false`), extend `/api/v1/health` with queue/worker status.
- `apps/api/app/core/config.py`: Add `SYNC_MAX_QUEUED`, `SYNC_HEARTBEAT_SECONDS`, `SYNC_STALE_SECONDS`, `SYNC_POLL_SECONDS`, `SYNC_LOG_MAX_LINES`, `ENABLE_INPROCESS_SCHEDULERS`.
- `apps/api/app/schemas/sync.py`, `apps/api/app/routers/sync.py`: Add `queued` status, `queue_position`, `GET /api/v1/sync/queue`, map `QueueFullError` -> `429`.

### 5. Infrastructure & Frontend
- `docker-compose.yaml`: Add `worker` service (`python -m app.worker`).
- `.docker/api/Dockerfile`: Update `--workers` to `2`.
- `apps/web/lib/api/sync.ts`, `apps/web/components/sync/portal-sync.tsx`, `apps/web/components/sync/sync-stage-stepper.tsx`: Support `"queued"` status, polling while `"queued" | "running"`, and queue position display.

## Verification Approach
- Run `pytest` against `TEST_DATABASE_URL` covering queue enqueue/cap, concurrent `claim_next`, single-running constraint, auto-sync dedupe, worker lifecycle, `recover_stale`, and API endpoints.
- Run `ruff check`, `pnpm generate:client`, `pnpm check-types`, and `pnpm lint`.
