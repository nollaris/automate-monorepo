"""Sync history persistence and database statistics."""

from typing import Any

from .common import (
    _clean_text,
    _coerce_uuid_str,
)
from .connection import _mask_dsn, _resolve_dsn, get_db_connection


def record_sync_history(
    job_id: str,
    scope: str,
    status: str,
    source: str = "manual",
    records_count: int = 0,
    message: str = "",
    triggered_by: str = "",
    started_at: str | None = None,
    finished_at: str | None = None,
    logs: list[str] | str | None = None,
    dsn: str | None = None,
) -> None:
    """Inserts or updates a sync job in PostgreSQL sync_history table (UUID PK)."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        job_uuid = _coerce_uuid_str(job_id)
        logs_str = "\n".join(logs) if isinstance(logs, list) else (logs or "")
        safe_actor = _clean_text(triggered_by)

        actor_user_id: int | None = None
        if safe_actor:
            cursor.execute(
                "SELECT id FROM public.system_users WHERE username = lower(%s)",
                (safe_actor,),
            )
            u_row = cursor.fetchone()
            if u_row:
                actor_user_id = u_row["id"]

        cursor.execute(
            """
            INSERT INTO public.sync_history (
                id, scope, source, status, records_count, message,
                triggered_by_user_id, triggered_by, started_at, finished_at, logs
            )
            VALUES (
                %s::uuid,
                %s,
                %s,
                %s,
                %s,
                %s,
                %s,
                %s,
                COALESCE((%s::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP),
                CASE
                    WHEN %s::text IS NOT NULL THEN GREATEST(
                        (%s::timestamp AT TIME ZONE 'Asia/Bangkok'),
                        COALESCE((%s::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP)
                    )
                    ELSE NULL
                END,
                %s
            )
            ON CONFLICT(id) DO UPDATE SET
                status = EXCLUDED.status,
                records_count = EXCLUDED.records_count,
                message = EXCLUDED.message,
                finished_at = CASE
                    WHEN EXCLUDED.finished_at IS NOT NULL THEN GREATEST(EXCLUDED.finished_at, public.sync_history.started_at)
                    ELSE public.sync_history.finished_at
                END,
                logs = EXCLUDED.logs
            """,
            (
                job_uuid,
                scope if scope in ("all", "paolo", "phyathai") else "all",
                source if source in ("manual", "auto") else "manual",
                status
                if status in ("queued", "running", "completed", "error", "cancelled")
                else "error",
                max(0, int(records_count or 0)),
                _clean_text(message),
                actor_user_id,
                safe_actor,
                started_at,
                finished_at,
                finished_at,
                started_at,
                _clean_text(logs_str),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def get_sync_history(
    limit: int = 30,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Fetches recent sync history ordered by started_at DESC."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id,
                   scope,
                   source,
                   status,
                   records_count,
                   COALESCE(message, '') AS message,
                   COALESCE(triggered_by, '') AS triggered_by,
                   COALESCE(started_at, queued_at) AS started_at,
                   finished_at,
                   COALESCE(logs, '') AS logs
            FROM public.sync_history
            ORDER BY COALESCE(started_at, queued_at) DESC, id DESC
            LIMIT %s
            """,
            (limit,),
        )
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def get_sync_history_item(
    job_id: str,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Fetches a single sync history record by ID."""
    job_uuid = _coerce_uuid_str(job_id)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id,
                   scope,
                   source,
                   status,
                   records_count,
                   COALESCE(message, '') AS message,
                   COALESCE(triggered_by, '') AS triggered_by,
                   COALESCE(started_at, queued_at) AS started_at,
                   finished_at,
                   COALESCE(logs, '') AS logs
            FROM public.sync_history
            WHERE id = %s::uuid
            """,
            (job_uuid,),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def clear_sync_history(dsn: str | None = None) -> int:
    """Clears all records in sync_history."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM public.sync_history")
        deleted = cursor.rowcount
        conn.commit()
        return deleted
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Database Diagnostics / Stats
# ----------------------------------------------------------------------


def get_database_stats(dsn: str | None = None) -> dict[str, Any]:
    """Returns database record counts and PostgreSQL storage size."""
    effective_dsn = _resolve_dsn(dsn)
    conn = get_db_connection(effective_dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) AS cnt FROM public.user_requests")
        requests_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.audit_logs")
        logs_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.sync_history")
        sync_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.system_users")
        users_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.user_sessions")
        sessions_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT pg_database_size(current_database()) AS size_bytes")
        size_row = cursor.fetchone()
        size_bytes = (
            int(size_row["size_bytes"])
            if size_row and size_row.get("size_bytes") is not None
            else 0
        )
    finally:
        conn.close()

    return {
        "requests_count": requests_count,
        "logs_count": logs_count,
        "sync_history_count": sync_count,
        "users_count": users_count,
        "sessions_count": sessions_count,
        "db_size_bytes": size_bytes,
        "db_dsn": _mask_dsn(effective_dsn),
    }
