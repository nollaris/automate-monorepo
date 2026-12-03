"""PostgreSQL-backed durable job queue over `public.sync_history` and `public.sync_job_logs`."""

import json
import uuid
from datetime import UTC, datetime
from typing import Any

import psycopg

from .. import config
from ..core.exceptions import ConflictError, TooManyRequestsError
from ..db.common import _clean_text, _coerce_uuid_str
from ..db.connection import ensure_db_initialized, get_db_connection
from ..db.security import encrypt_portal_password


class QueueFullError(TooManyRequestsError):
    """Raised when the manual sync queue has reached its waiting capacity."""

    default_message = "Sync queue is full. Please wait for pending jobs to finish."


class DuplicateAutoJobError(ConflictError):
    """Raised when an auto-sync job for the same scope is already queued or running."""

    default_message = (
        "An automatic sync job for this scope is already queued or running."
    )


def _ts_to_epoch(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, datetime):
        dt = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
        return dt.timestamp()
    try:
        dt = datetime.fromisoformat(str(value))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.timestamp()
    except ValueError:
        return None


def _parse_result(value: Any) -> dict[str, Any] | None:
    if value is None:
        return None
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None
    return None


def _row_to_job_dict(
    row: dict[str, Any],
    *,
    logs: list[str] | None = None,
    queue_position: int | None = None,
) -> dict[str, Any]:
    created_epoch = (
        _ts_to_epoch(row.get("queued_at")) or _ts_to_epoch(row.get("started_at")) or 0.0
    )
    finished_epoch = _ts_to_epoch(row.get("finished_at"))
    status = str(row.get("status") or "error")
    step = row.get("step") or status
    return {
        "id": str(row["id"]),
        "scope": row.get("scope") or "all",
        "source": row.get("source") or "manual",
        "status": status,
        "step": step,
        "progress": int(row.get("progress") or 0),
        "message": row.get("message") or "",
        "logs": logs if logs is not None else [],
        "log_total": int(row.get("log_total") or 0),
        "result": _parse_result(row.get("result")),
        "error": row.get("error"),
        "triggered_by": row.get("triggered_by") or "",
        "created_at": created_epoch,
        "finished_at": finished_epoch,
        "queue_position": queue_position,
    }


def enqueue(
    *,
    scope: str,
    source: str = "manual",
    triggered_by: str = "",
    portal_username: str = "",
    password: str = "",
    max_queued: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Enqueues a sync job in PostgreSQL and emits `NOTIFY sync_jobs`."""
    ensure_db_initialized(dsn)
    job_id = str(uuid.uuid4())
    normalized_scope = (
        scope if scope in ("all", "paolo", "phyathai", "prasit") else "all"
    )
    normalized_source = source if source in ("manual", "auto") else "manual"
    safe_actor = _clean_text(triggered_by)
    safe_portal_user = _clean_text(portal_username)
    encrypted_pw = encrypt_portal_password(password) if password else None
    cap = config.SYNC_MAX_QUEUED if max_queued is None else max_queued

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if normalized_source == "manual":
            cursor.execute(
                "SELECT COUNT(*) AS cnt FROM public.sync_history WHERE status = 'queued'"
            )
            waiting_cnt = int(cursor.fetchone()["cnt"])
            if waiting_cnt >= cap:
                raise QueueFullError(
                    f"Sync queue is full ({waiting_cnt}/{cap} waiting). Please try again later."
                )

        actor_user_id: int | None = None
        if safe_actor:
            cursor.execute(
                "SELECT id FROM public.system_users WHERE username = lower(%s)",
                (safe_actor,),
            )
            u_row = cursor.fetchone()
            if u_row:
                actor_user_id = u_row["id"]

        try:
            cursor.execute(
                """
                INSERT INTO public.sync_history (
                    id, scope, source, status, step, progress, message,
                    triggered_by_user_id, triggered_by, portal_username,
                    encrypted_password, queued_at, started_at
                )
                VALUES (
                    %s::uuid, %s, %s, 'queued', 'queued', 0, %s,
                    %s, %s, %s,
                    %s, CURRENT_TIMESTAMP, NULL
                )
                RETURNING id, scope, source, status, step, progress, message,
                          triggered_by, queued_at, started_at, finished_at,
                          log_total, result, error
                """,
                (
                    job_id,
                    normalized_scope,
                    normalized_source,
                    "Queued, waiting for worker...",
                    actor_user_id,
                    safe_actor,
                    safe_portal_user,
                    encrypted_pw,
                ),
            )
        except psycopg.errors.UniqueViolation as exc:
            conn.rollback()
            raise DuplicateAutoJobError(
                f"Auto-sync job for scope '{normalized_scope}' is already queued or running."
            ) from exc

        row = dict(cursor.fetchone())
        cursor.execute(
            """
            SELECT COUNT(*) AS pos
            FROM public.sync_history
            WHERE status = 'queued'
              AND (queued_at < %s::timestamptz OR (queued_at = %s::timestamptz AND id <= %s::uuid))
            """,
            (row["queued_at"], row["queued_at"], row["id"]),
        )
        queue_pos = int(cursor.fetchone()["pos"])
        cursor.execute("NOTIFY sync_jobs")
        conn.commit()
        return _row_to_job_dict(row, logs=[], queue_position=queue_pos)
    finally:
        conn.close()


def _fetch_job_row(cursor: psycopg.Cursor[Any], job_uuid: str) -> dict[str, Any] | None:
    cursor.execute(
        """
        SELECT id, scope, source, status, step, progress,
               COALESCE(message, '') AS message,
               COALESCE(triggered_by, '') AS triggered_by,
               queued_at, started_at, finished_at,
               log_total, result, error,
               COALESCE(logs, '') AS legacy_logs
        FROM public.sync_history
        WHERE id = %s::uuid
        """,
        (job_uuid,),
    )
    row = cursor.fetchone()
    return dict(row) if row else None


def _hydrate_job(
    cursor: psycopg.Cursor[Any],
    row: dict[str, Any],
    *,
    log_offset: int | None = None,
    tail: int | None = None,
) -> dict[str, Any]:
    job_uuid = str(row["id"])
    max_lines = config.SYNC_LOG_MAX_LINES if tail is None else tail

    if log_offset is not None:
        cursor.execute(
            """
            SELECT line
            FROM public.sync_job_logs
            WHERE job_id = %s::uuid AND seq > %s
            ORDER BY seq ASC
            """,
            (job_uuid, max(0, log_offset)),
        )
        logs = [r["line"] for r in cursor.fetchall()]
    else:
        cursor.execute(
            """
            SELECT line FROM (
                SELECT seq, line
                FROM public.sync_job_logs
                WHERE job_id = %s::uuid
                ORDER BY seq DESC
                LIMIT %s
            ) sub
            ORDER BY seq ASC
            """,
            (job_uuid, max_lines),
        )
        logs = [r["line"] for r in cursor.fetchall()]

    if not logs and log_offset is None and row.get("legacy_logs"):
        legacy_lines = [line for line in str(row["legacy_logs"]).splitlines() if line]
        logs = legacy_lines[-max_lines:]
        if not row.get("log_total"):
            row["log_total"] = len(legacy_lines)

    queue_pos: int | None = None
    if row.get("status") == "queued":
        cursor.execute(
            """
            SELECT COUNT(*) AS pos
            FROM public.sync_history
            WHERE status = 'queued'
              AND (queued_at < %s::timestamptz OR (queued_at = %s::timestamptz AND id <= %s::uuid))
            """,
            (row["queued_at"], row["queued_at"], job_uuid),
        )
        queue_pos = int(cursor.fetchone()["pos"])

    return _row_to_job_dict(row, logs=logs, queue_position=queue_pos)


def get(
    job_id: str,
    *,
    log_offset: int | None = None,
    tail: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Fetches a sync job and its logs from PostgreSQL."""
    try:
        job_uuid = _coerce_uuid_str(job_id)
    except ValueError:
        return None

    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        row = _fetch_job_row(cursor, job_uuid)
        if not row:
            return None
        return _hydrate_job(cursor, row, log_offset=log_offset, tail=tail)
    finally:
        conn.close()


def current(dsn: str | None = None) -> dict[str, Any] | None:
    """Returns the running job, else oldest queued job, else most recent finished job."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, scope, source, status, step, progress,
                   COALESCE(message, '') AS message,
                   COALESCE(triggered_by, '') AS triggered_by,
                   queued_at, started_at, finished_at,
                   log_total, result, error,
                   COALESCE(logs, '') AS legacy_logs
            FROM public.sync_history
            ORDER BY
                CASE status
                    WHEN 'running' THEN 0
                    WHEN 'queued' THEN 1
                    ELSE 2
                END ASC,
                CASE WHEN status = 'queued' THEN queued_at END ASC,
                COALESCE(started_at, queued_at) DESC,
                id DESC
            LIMIT 1
            """
        )
        row = cursor.fetchone()
        if not row:
            return None
        return _hydrate_job(cursor, dict(row))
    finally:
        conn.close()


def request_cancel(
    job_id: str | None = None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Cancels a queued job immediately or flags a running job for cancellation."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        target_uuid: str | None = None
        if job_id:
            try:
                target_uuid = _coerce_uuid_str(job_id)
            except ValueError:
                return None
        else:
            cursor.execute(
                """
                SELECT id
                FROM public.sync_history
                WHERE status IN ('running', 'queued')
                ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END ASC, queued_at ASC
                LIMIT 1
                """
            )
            active_row = cursor.fetchone()
            if active_row:
                target_uuid = str(active_row["id"])

        if not target_uuid:
            return None

        cursor.execute(
            "SELECT status, progress FROM public.sync_history WHERE id = %s::uuid",
            (target_uuid,),
        )
        existing = cursor.fetchone()
        if not existing:
            return None

        if existing["status"] == "queued":
            cursor.execute(
                """
                UPDATE public.sync_history
                SET status = 'cancelled',
                    step = 'cancelled',
                    message = 'Sync job cancelled by user.',
                    encrypted_password = NULL,
                    cancel_requested = TRUE,
                    finished_at = CURRENT_TIMESTAMP
                WHERE id = %s::uuid AND status = 'queued'
                """,
                (target_uuid,),
            )
            conn.commit()
            append_logs(
                target_uuid,
                [
                    f"[{int(existing.get('progress') or 0)}%] Sync job cancelled by user."
                ],
                dsn=dsn,
            )
        elif existing["status"] == "running":
            cursor.execute(
                """
                UPDATE public.sync_history
                SET cancel_requested = TRUE
                WHERE id = %s::uuid AND status = 'running'
                """,
                (target_uuid,),
            )
            conn.commit()

        row = _fetch_job_row(cursor, target_uuid)
        return _hydrate_job(cursor, row) if row else None
    finally:
        conn.close()


def metrics(dsn: str | None = None) -> dict[str, Any]:
    """Returns queue counts and worker liveness diagnostics."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT status, COUNT(*) AS cnt
            FROM public.sync_history
            WHERE queued_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
               OR status IN ('queued', 'running')
            GROUP BY status
            """
        )
        counts = {
            "queued": 0,
            "running": 0,
            "completed": 0,
            "error": 0,
            "cancelled": 0,
        }
        for row in cursor.fetchall():
            st = str(row["status"])
            if st in counts:
                counts[st] = int(row["cnt"])

        cursor.execute(
            """
            SELECT MAX(heartbeat_at) AS last_heartbeat
            FROM public.sync_history
            WHERE status = 'running'
              AND heartbeat_at >= CURRENT_TIMESTAMP - (%s * INTERVAL '1 second')
            """,
            (config.SYNC_STALE_SECONDS,),
        )
        hb_row = cursor.fetchone()
        worker_alive = bool(hb_row and hb_row["last_heartbeat"] is not None)
        return {
            "counts": counts,
            "waiting": counts["queued"],
            "active": counts["running"],
            "worker_alive": worker_alive,
            "max_queued": config.SYNC_MAX_QUEUED,
        }
    finally:
        conn.close()


def claim_next(worker_id: str, *, dsn: str | None = None) -> dict[str, Any] | None:
    """Atomically claims the oldest queued job if no job is currently running."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        try:
            cursor.execute(
                """
                UPDATE public.sync_history
                SET status = 'running',
                    step = 'starting',
                    message = 'Starting sync job...',
                    started_at = CURRENT_TIMESTAMP,
                    heartbeat_at = CURRENT_TIMESTAMP,
                    worker_id = %s
                WHERE id = (
                    SELECT id
                    FROM public.sync_history
                    WHERE status = 'queued'
                    ORDER BY queued_at ASC, id ASC
                    FOR UPDATE SKIP LOCKED
                    LIMIT 1
                )
                AND NOT EXISTS (
                    SELECT 1 FROM public.sync_history WHERE status = 'running'
                )
                RETURNING id, scope, source, triggered_by, portal_username,
                          encrypted_password, cancel_requested, queued_at
                """,
                (worker_id,),
            )
        except psycopg.errors.UniqueViolation:
            conn.rollback()
            return None

        row = cursor.fetchone()
        if not row:
            conn.rollback()
            return None

        claimed = dict(row)
        cursor.execute(
            "UPDATE public.sync_history SET encrypted_password = NULL WHERE id = %s::uuid",
            (claimed["id"],),
        )
        conn.commit()
        return claimed
    finally:
        conn.close()


def heartbeat(
    job_id: str,
    worker_id: str,
    *,
    progress: int | None = None,
    step: str | None = None,
    message: str | None = None,
    dsn: str | None = None,
) -> bool:
    """Updates worker heartbeat and returns whether cancellation was requested."""
    job_uuid = _coerce_uuid_str(job_id)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.sync_history
            SET heartbeat_at = CURRENT_TIMESTAMP,
                progress = COALESCE(%s, progress),
                step = COALESCE(%s, step),
                message = COALESCE(%s, message)
            WHERE id = %s::uuid
              AND worker_id = %s
              AND status = 'running'
            RETURNING cancel_requested
            """,
            (
                progress,
                step,
                _clean_text(message) if message is not None else None,
                job_uuid,
                worker_id,
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return bool(row["cancel_requested"]) if row else False
    finally:
        conn.close()


def append_logs(
    job_id: str,
    lines: list[str],
    *,
    max_lines: int | None = None,
    dsn: str | None = None,
) -> None:
    """Appends log lines to `sync_job_logs` and caps stored rows to `max_lines`."""
    if not lines:
        return
    job_uuid = _coerce_uuid_str(job_id)
    cap = config.SYNC_LOG_MAX_LINES if max_lines is None else max_lines
    cleaned = [_clean_text(line) for line in lines if line]
    if not cleaned:
        return

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.sync_history
            SET log_total = log_total + %s
            WHERE id = %s::uuid
            RETURNING log_total
            """,
            (len(cleaned), job_uuid),
        )
        row = cursor.fetchone()
        if not row:
            conn.rollback()
            return
        new_total = int(row["log_total"])
        start_seq = new_total - len(cleaned) + 1
        cursor.executemany(
            """
            INSERT INTO public.sync_job_logs (job_id, seq, line)
            VALUES (%s::uuid, %s, %s)
            ON CONFLICT (job_id, seq) DO UPDATE SET line = EXCLUDED.line
            """,
            [(job_uuid, start_seq + idx, text) for idx, text in enumerate(cleaned)],
        )
        if new_total > cap:
            cursor.execute(
                """
                DELETE FROM public.sync_job_logs
                WHERE job_id = %s::uuid AND seq <= %s
                """,
                (job_uuid, new_total - cap),
            )
        conn.commit()
    finally:
        conn.close()


def finish(
    job_id: str,
    worker_id: str,
    *,
    status: str,
    step: str | None = None,
    progress: int | None = None,
    message: str | None = None,
    records_count: int = 0,
    result: dict[str, Any] | None = None,
    error: str | None = None,
    dsn: str | None = None,
) -> bool:
    """Finalizes a running sync job guarded by `worker_id` and `status='running'`."""
    job_uuid = _coerce_uuid_str(job_id)
    safe_status = status if status in ("completed", "error", "cancelled") else "error"
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT string_agg(line, E'\n' ORDER BY seq ASC) AS logs_text
            FROM public.sync_job_logs
            WHERE job_id = %s::uuid
            """,
            (job_uuid,),
        )
        logs_row = cursor.fetchone()
        logs_text = logs_row["logs_text"] if logs_row else None

        cursor.execute(
            """
            UPDATE public.sync_history
            SET status = %s,
                step = COALESCE(%s, step),
                progress = COALESCE(%s, progress),
                message = COALESCE(%s, message),
                records_count = %s,
                result = %s::jsonb,
                error = %s,
                logs = COALESCE(%s, logs),
                encrypted_password = NULL,
                finished_at = CURRENT_TIMESTAMP
            WHERE id = %s::uuid
              AND worker_id = %s
              AND status = 'running'
            """,
            (
                safe_status,
                step,
                progress,
                _clean_text(message) if message is not None else None,
                max(0, int(records_count or 0)),
                json.dumps(result) if result is not None else None,
                _clean_text(error) if error is not None else None,
                _clean_text(logs_text) if logs_text is not None else None,
                job_uuid,
                worker_id,
            ),
        )
        updated = cursor.rowcount > 0
        conn.commit()
        return updated
    finally:
        conn.close()


def recover_stale(
    max_age_seconds: int | None = None,
    *,
    dsn: str | None = None,
) -> int:
    """Marks running jobs with stale heartbeats as failed (`worker lost`)."""
    ensure_db_initialized(dsn)
    age = config.SYNC_STALE_SECONDS if max_age_seconds is None else max_age_seconds
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.sync_history
            SET status = 'error',
                step = 'error',
                error = 'worker lost',
                message = 'Sync job failed: worker lost.',
                encrypted_password = NULL,
                finished_at = CURRENT_TIMESTAMP
            WHERE status = 'running'
              AND COALESCE(heartbeat_at, started_at, queued_at) <
                  CURRENT_TIMESTAMP - (%s * INTERVAL '1 second')
            """,
            (age,),
        )
        recovered = cursor.rowcount
        conn.commit()
        return recovered
    finally:
        conn.close()
