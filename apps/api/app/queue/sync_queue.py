"""PostgreSQL-backed durable job queue over `public.sync_history` and `public.sync_job_logs`."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from .. import config
from ..core.exceptions import ConflictError, TooManyRequestsError
from ..db.common import _clean_text, _coerce_uuid_str
from ..db.engine import (
    ensure_db_initialized,
    get_session_context,
    is_unique_violation,
    normalize_row,
)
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


async def enqueue(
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
    await ensure_db_initialized(dsn)
    job_id = str(uuid.uuid4())
    normalized_scope = "all"
    normalized_source = source if source in ("manual", "auto") else "manual"
    safe_actor = _clean_text(triggered_by)
    safe_portal_user = _clean_text(portal_username)
    encrypted_pw = encrypt_portal_password(password) if password else None
    cap = config.SYNC_MAX_QUEUED if max_queued is None else max_queued

    async with get_session_context(dsn) as s:
        if normalized_source == "manual":
            waiting_cnt = int(
                (
                    await s.execute(
                        text(
                            "SELECT COUNT(*) AS cnt FROM public.sync_history WHERE status = 'queued'"
                        )
                    )
                ).scalar_one()
            )
            if waiting_cnt >= cap:
                raise QueueFullError(
                    f"Sync queue is full ({waiting_cnt}/{cap} waiting). Please try again later."
                )

        actor_user_id: int | None = None
        if safe_actor:
            actor_user_id = (
                await s.execute(
                    text(
                        "SELECT id FROM public.system_users WHERE username = lower(:actor)"
                    ),
                    {"actor": safe_actor},
                )
            ).scalar_one_or_none()

        try:
            row = (
                (
                    await s.execute(
                        text(
                            """
                        INSERT INTO public.sync_history (
                            id, scope, source, status, step, progress, message,
                            triggered_by_user_id, triggered_by, portal_username,
                            encrypted_password, queued_at, started_at
                        )
                        VALUES (
                            CAST(:job_id AS uuid), :scope, :source, 'queued', 'queued', 0, :message,
                            :actor_user_id, :triggered_by, :portal_username,
                            :encrypted_password, CURRENT_TIMESTAMP, NULL
                        )
                        RETURNING id, scope, source, status, step, progress, message,
                                  triggered_by, queued_at, started_at, finished_at,
                                  log_total, result, error
                        """
                        ),
                        {
                            "job_id": job_id,
                            "scope": normalized_scope,
                            "source": normalized_source,
                            "message": "Queued, waiting for worker...",
                            "actor_user_id": actor_user_id,
                            "triggered_by": safe_actor,
                            "portal_username": safe_portal_user,
                            "encrypted_password": encrypted_pw,
                        },
                    )
                )
                .mappings()
                .one()
            )
        except IntegrityError as exc:
            if is_unique_violation(exc):
                raise DuplicateAutoJobError(
                    f"Auto-sync job for scope '{normalized_scope}' is already queued or running."
                ) from exc
            raise

        raw_queued_at = row["queued_at"]
        row_dict = normalize_row(row)
        queue_pos = int(
            (
                await s.execute(
                    text(
                        """
                        SELECT COUNT(*) AS pos
                        FROM public.sync_history
                        WHERE status = 'queued'
                          AND (
                              queued_at < :queued_at
                              OR (queued_at = :queued_at AND id <= CAST(:job_id AS uuid))
                          )
                        """
                    ),
                    {"queued_at": raw_queued_at, "job_id": row_dict["id"]},
                )
            ).scalar_one()
        )
        await s.execute(text("NOTIFY sync_jobs"))
        await s.commit()
        return _row_to_job_dict(row_dict, logs=[], queue_position=queue_pos)


async def _fetch_job_row(session: AsyncSession, job_uuid: str) -> dict[str, Any] | None:
    row = (
        (
            await session.execute(
                text(
                    """
                SELECT id, scope, source, status, step, progress,
                       COALESCE(message, '') AS message,
                       COALESCE(triggered_by, '') AS triggered_by,
                       queued_at, started_at, finished_at,
                       log_total, result, error,
                       COALESCE(logs, '') AS legacy_logs
                FROM public.sync_history
                WHERE id = CAST(:job_uuid AS uuid)
                """
                ),
                {"job_uuid": job_uuid},
            )
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


async def _hydrate_job(
    session: AsyncSession,
    row: dict[str, Any],
    *,
    log_offset: int | None = None,
    tail: int | None = None,
) -> dict[str, Any]:
    job_uuid = str(row["id"])
    max_lines = config.SYNC_LOG_MAX_LINES if tail is None else tail

    if log_offset is not None:
        log_rows = (
            (
                await session.execute(
                    text(
                        """
                    SELECT line
                    FROM public.sync_job_logs
                    WHERE job_id = CAST(:job_uuid AS uuid) AND seq > :log_offset
                    ORDER BY seq ASC
                    """
                    ),
                    {"job_uuid": job_uuid, "log_offset": max(0, log_offset)},
                )
            )
            .scalars()
            .all()
        )
        logs = list(log_rows)
    else:
        log_rows = (
            (
                await session.execute(
                    text(
                        """
                    SELECT line FROM (
                        SELECT seq, line
                        FROM public.sync_job_logs
                        WHERE job_id = CAST(:job_uuid AS uuid)
                        ORDER BY seq DESC
                        LIMIT :max_lines
                    ) sub
                    ORDER BY seq ASC
                    """
                    ),
                    {"job_uuid": job_uuid, "max_lines": max_lines},
                )
            )
            .scalars()
            .all()
        )
        logs = list(log_rows)

    if not logs and log_offset is None and row.get("legacy_logs"):
        legacy_lines = [line for line in str(row["legacy_logs"]).splitlines() if line]
        logs = legacy_lines[-max_lines:]
        if not row.get("log_total"):
            row["log_total"] = len(legacy_lines)

    queue_pos: int | None = None
    if row.get("status") == "queued":
        queue_pos = int(
            (
                await session.execute(
                    text(
                        """
                        SELECT COUNT(*) AS pos
                        FROM public.sync_history
                        WHERE status = 'queued'
                          AND (
                              queued_at < :queued_at
                              OR (queued_at = :queued_at AND id <= CAST(:job_uuid AS uuid))
                          )
                        """
                    ),
                    {"queued_at": row["queued_at"], "job_uuid": job_uuid},
                )
            ).scalar_one()
        )

    return _row_to_job_dict(normalize_row(row), logs=logs, queue_position=queue_pos)


async def get(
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

    await ensure_db_initialized(dsn)
    async with get_session_context(dsn) as s:
        row = await _fetch_job_row(s, job_uuid)
        if not row:
            return None
        return await _hydrate_job(s, row, log_offset=log_offset, tail=tail)


async def current(dsn: str | None = None) -> dict[str, Any] | None:
    """Returns the running job, else oldest queued job, else most recent finished job."""
    await ensure_db_initialized(dsn)
    async with get_session_context(dsn) as s:
        row = (
            (
                await s.execute(
                    text(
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
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        return await _hydrate_job(s, dict(row))


async def request_cancel(
    job_id: str | None = None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Cancels a queued job immediately or flags a running job for cancellation."""
    await ensure_db_initialized(dsn)
    needs_cancel_log = False
    cancel_log_progress = 0
    target_uuid: str | None = None

    async with get_session_context(dsn) as s:
        if job_id:
            try:
                target_uuid = _coerce_uuid_str(job_id)
            except ValueError:
                return None
        else:
            active_id = (
                await s.execute(
                    text(
                        """
                        SELECT id
                        FROM public.sync_history
                        WHERE status IN ('running', 'queued')
                        ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END ASC, queued_at ASC
                        LIMIT 1
                        """
                    )
                )
            ).scalar_one_or_none()
            if active_id is not None:
                target_uuid = str(active_id)

        if not target_uuid:
            return None

        existing = (
            (
                await s.execute(
                    text(
                        "SELECT status, progress FROM public.sync_history WHERE id = CAST(:job_uuid AS uuid)"
                    ),
                    {"job_uuid": target_uuid},
                )
            )
            .mappings()
            .first()
        )
        if not existing:
            return None

        if existing["status"] == "queued":
            await s.execute(
                text(
                    """
                    UPDATE public.sync_history
                    SET status = 'cancelled',
                        step = 'cancelled',
                        message = 'Sync job cancelled by user.',
                        encrypted_password = NULL,
                        cancel_requested = TRUE,
                        finished_at = CURRENT_TIMESTAMP
                    WHERE id = CAST(:job_uuid AS uuid) AND status = 'queued'
                    """
                ),
                {"job_uuid": target_uuid},
            )
            needs_cancel_log = True
            cancel_log_progress = int(existing.get("progress") or 0)
            await s.commit()
        elif existing["status"] == "running":
            await s.execute(
                text(
                    """
                    UPDATE public.sync_history
                    SET cancel_requested = TRUE
                    WHERE id = CAST(:job_uuid AS uuid) AND status = 'running'
                    """
                ),
                {"job_uuid": target_uuid},
            )
            await s.commit()

    if needs_cancel_log and target_uuid:
        await append_logs(
            target_uuid,
            [f"[{cancel_log_progress}%] Sync job cancelled by user."],
            dsn=dsn,
        )

    if not target_uuid:
        return None
    async with get_session_context(dsn) as s:
        row = await _fetch_job_row(s, target_uuid)
        return await _hydrate_job(s, row) if row else None


async def metrics(dsn: str | None = None) -> dict[str, Any]:
    """Returns queue counts and worker liveness diagnostics."""
    await ensure_db_initialized(dsn)
    async with get_session_context(dsn) as s:
        rows = (
            (
                await s.execute(
                    text(
                        """
                    SELECT status, COUNT(*) AS cnt
                    FROM public.sync_history
                    WHERE queued_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
                       OR status IN ('queued', 'running')
                    GROUP BY status
                    """
                    )
                )
            )
            .mappings()
            .all()
        )
        counts = {
            "queued": 0,
            "running": 0,
            "completed": 0,
            "error": 0,
            "cancelled": 0,
        }
        for row in rows:
            st = str(row["status"])
            if st in counts:
                counts[st] = int(row["cnt"])

        last_hb = (
            await s.execute(
                text(
                    """
                    SELECT MAX(heartbeat_at) AS last_heartbeat
                    FROM public.sync_history
                    WHERE status = 'running'
                      AND heartbeat_at >= CURRENT_TIMESTAMP - (:stale_seconds * INTERVAL '1 second')
                    """
                ),
                {"stale_seconds": config.SYNC_STALE_SECONDS},
            )
        ).scalar_one_or_none()
        return {
            "counts": counts,
            "waiting": counts["queued"],
            "active": counts["running"],
            "worker_alive": last_hb is not None,
            "max_queued": config.SYNC_MAX_QUEUED,
        }


async def claim_next(
    worker_id: str, *, dsn: str | None = None
) -> dict[str, Any] | None:
    """Atomically claims the oldest queued job if no job is currently running."""
    await ensure_db_initialized(dsn)
    async with get_session_context(dsn) as s:
        try:
            row = (
                (
                    await s.execute(
                        text(
                            """
                        UPDATE public.sync_history
                        SET status = 'running',
                            step = 'starting',
                            message = 'Starting sync job...',
                            started_at = CURRENT_TIMESTAMP,
                            heartbeat_at = CURRENT_TIMESTAMP,
                            worker_id = :worker_id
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
                        """
                        ),
                        {"worker_id": worker_id},
                    )
                )
                .mappings()
                .first()
            )
        except IntegrityError as exc:
            await s.rollback()
            if is_unique_violation(exc):
                return None
            raise

        if not row:
            await s.rollback()
            return None

        claimed = normalize_row(row)
        await s.execute(
            text(
                "UPDATE public.sync_history SET encrypted_password = NULL WHERE id = CAST(:job_id AS uuid)"
            ),
            {"job_id": claimed["id"]},
        )
        await s.commit()
        return claimed


async def heartbeat(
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
    async with get_session_context(dsn) as s:
        cancel_req = (
            await s.execute(
                text(
                    """
                    UPDATE public.sync_history
                    SET heartbeat_at = CURRENT_TIMESTAMP,
                        progress = COALESCE(:progress, progress),
                        step = COALESCE(:step, step),
                        message = COALESCE(:message, message)
                    WHERE id = CAST(:job_uuid AS uuid)
                      AND worker_id = :worker_id
                      AND status = 'running'
                    RETURNING cancel_requested
                    """
                ),
                {
                    "progress": progress,
                    "step": step,
                    "message": _clean_text(message) if message is not None else None,
                    "job_uuid": job_uuid,
                    "worker_id": worker_id,
                },
            )
        ).scalar_one_or_none()
        await s.commit()
        return bool(cancel_req) if cancel_req is not None else False


async def append_logs(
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
    cleaned = [_clean_text(line) or "" for line in lines if line]
    if not cleaned:
        return

    async with get_session_context(dsn) as s:
        new_total_val = (
            await s.execute(
                text(
                    """
                    UPDATE public.sync_history
                    SET log_total = log_total + :delta
                    WHERE id = CAST(:job_uuid AS uuid)
                    RETURNING log_total
                    """
                ),
                {"delta": len(cleaned), "job_uuid": job_uuid},
            )
        ).scalar_one_or_none()
        if new_total_val is None:
            await s.rollback()
            return

        new_total = int(new_total_val)
        start_seq = new_total - len(cleaned) + 1
        await s.execute(
            text(
                """
                INSERT INTO public.sync_job_logs (job_id, seq, line)
                VALUES (CAST(:job_uuid AS uuid), :seq, :line)
                ON CONFLICT (job_id, seq) DO UPDATE SET line = EXCLUDED.line
                """
            ),
            [
                {"job_uuid": job_uuid, "seq": start_seq + idx, "line": line_text}
                for idx, line_text in enumerate(cleaned)
            ],
        )
        if new_total > cap:
            await s.execute(
                text(
                    """
                    DELETE FROM public.sync_job_logs
                    WHERE job_id = CAST(:job_uuid AS uuid) AND seq <= :cutoff
                    """
                ),
                {"job_uuid": job_uuid, "cutoff": new_total - cap},
            )
        await s.commit()


async def finish(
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
    async with get_session_context(dsn) as s:
        logs_text = (
            await s.execute(
                text(
                    """
                    SELECT string_agg(line, E'\n' ORDER BY seq ASC) AS logs_text
                    FROM public.sync_job_logs
                    WHERE job_id = CAST(:job_uuid AS uuid)
                    """
                ),
                {"job_uuid": job_uuid},
            )
        ).scalar_one_or_none()

        res = await s.execute(
            text(
                """
                UPDATE public.sync_history
                SET status = :status,
                    step = COALESCE(:step, step),
                    progress = COALESCE(:progress, progress),
                    message = COALESCE(:message, message),
                    records_count = :records_count,
                    result = CAST(:result AS jsonb),
                    error = :error,
                    logs = COALESCE(:logs_text, logs),
                    encrypted_password = NULL,
                    finished_at = CURRENT_TIMESTAMP
                WHERE id = CAST(:job_uuid AS uuid)
                  AND worker_id = :worker_id
                  AND status = 'running'
                """
            ),
            {
                "status": safe_status,
                "step": step,
                "progress": progress,
                "message": _clean_text(message) if message is not None else None,
                "records_count": max(0, int(records_count or 0)),
                "result": json.dumps(result) if result is not None else None,
                "error": _clean_text(error) if error is not None else None,
                "logs_text": _clean_text(logs_text) if logs_text is not None else None,
                "job_uuid": job_uuid,
                "worker_id": worker_id,
            },
        )
        updated = int(res.rowcount or 0) > 0
        await s.commit()
        return updated


async def recover_stale(
    max_age_seconds: int | None = None,
    *,
    dsn: str | None = None,
) -> int:
    """Marks running jobs with stale heartbeats as failed (`worker lost`)."""
    await ensure_db_initialized(dsn)
    age = config.SYNC_STALE_SECONDS if max_age_seconds is None else max_age_seconds
    async with get_session_context(dsn) as s:
        res = await s.execute(
            text(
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
                      CURRENT_TIMESTAMP - (:age * INTERVAL '1 second')
                """
            ),
            {"age": age},
        )
        recovered = int(res.rowcount or 0)
        await s.commit()
        return recovered
