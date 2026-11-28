"""Database operations for log retention policies and automatic database cleanup."""

import json
from typing import Any

from .connection import ensure_db_initialized, get_db_connection

RETENTION_LIMITS: dict[str, dict[str, int]] = {
    "clear_interval_hours": {"min": 1, "max": 168},
    "audit_retention_days": {"min": 1, "max": 365},
    "audit_max_records": {"min": 100, "max": 500_000},
    "sync_retention_days": {"min": 1, "max": 365},
    "sync_max_records": {"min": 50, "max": 50_000},
    "session_retention_days": {"min": 1, "max": 90},
}

_DEFAULT_LOG_RETENTION_SETTINGS: dict[str, Any] = {
    "auto_clear_enabled": True,
    "clear_interval_hours": 24,
    "audit_retention_days": 90,
    "audit_max_records": 50_000,
    "sync_retention_days": 30,
    "sync_max_records": 1_000,
    "session_retention_days": 7,
    "last_cleared_at": None,
    "last_clear_summary": None,
    "updated_at": None,
    "limits": RETENTION_LIMITS,
}


def _row_to_settings_dict(row: dict[str, Any]) -> dict[str, Any]:
    summary = row.get("last_clear_summary")
    if isinstance(summary, str):
        try:
            summary = json.loads(summary)
        except Exception:
            summary = None
    return {
        "auto_clear_enabled": bool(row["auto_clear_enabled"]),
        "clear_interval_hours": int(row["clear_interval_hours"] or 24),
        "audit_retention_days": int(row["audit_retention_days"] or 90),
        "audit_max_records": int(row["audit_max_records"] or 50_000),
        "sync_retention_days": int(row["sync_retention_days"] or 30),
        "sync_max_records": int(row["sync_max_records"] or 1_000),
        "session_retention_days": int(row["session_retention_days"] or 7),
        "last_cleared_at": row.get("last_cleared_at"),
        "last_clear_summary": summary,
        "updated_at": row.get("updated_at"),
        "limits": RETENTION_LIMITS,
    }


def get_log_retention_settings(dsn: str | None = None) -> dict[str, Any]:
    """Returns persisted log retention & auto-cleanup configuration."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT auto_clear_enabled, clear_interval_hours,
                   audit_retention_days, audit_max_records,
                   sync_retention_days, sync_max_records,
                   session_retention_days,
                   last_cleared_at, last_clear_summary, updated_at
            FROM public.log_retention_settings
            WHERE id = 1
            """
        )
        row = cursor.fetchone()
        if not row:
            return dict(_DEFAULT_LOG_RETENTION_SETTINGS)
        return _row_to_settings_dict(dict(row))
    finally:
        conn.close()


def upsert_log_retention_settings(
    *,
    auto_clear_enabled: bool,
    clear_interval_hours: int,
    audit_retention_days: int,
    audit_max_records: int,
    sync_retention_days: int,
    sync_max_records: int,
    session_retention_days: int,
    updated_by: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Creates or updates the singleton log retention configuration."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO public.log_retention_settings (
                id, auto_clear_enabled, clear_interval_hours,
                audit_retention_days, audit_max_records,
                sync_retention_days, sync_max_records,
                session_retention_days, updated_by
            )
            VALUES (1, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                auto_clear_enabled = EXCLUDED.auto_clear_enabled,
                clear_interval_hours = EXCLUDED.clear_interval_hours,
                audit_retention_days = EXCLUDED.audit_retention_days,
                audit_max_records = EXCLUDED.audit_max_records,
                sync_retention_days = EXCLUDED.sync_retention_days,
                sync_max_records = EXCLUDED.sync_max_records,
                session_retention_days = EXCLUDED.session_retention_days,
                updated_by = EXCLUDED.updated_by
            RETURNING auto_clear_enabled, clear_interval_hours,
                      audit_retention_days, audit_max_records,
                      sync_retention_days, sync_max_records,
                      session_retention_days,
                      last_cleared_at, last_clear_summary, updated_at
            """,
            (
                auto_clear_enabled,
                clear_interval_hours,
                audit_retention_days,
                audit_max_records,
                sync_retention_days,
                sync_max_records,
                session_retention_days,
                updated_by,
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return _row_to_settings_dict(dict(row))
    finally:
        conn.close()


def run_log_retention_cleanup(dsn: str | None = None) -> dict[str, Any]:
    """
    Prunes audit_logs, sync_history, user_sessions, and refresh_tokens
    according to configured age and max-record limits.
    """
    ensure_db_initialized(dsn)
    cfg = get_log_retention_settings(dsn=dsn)

    audit_days = int(cfg["audit_retention_days"])
    audit_max = int(cfg["audit_max_records"])
    sync_days = int(cfg["sync_retention_days"])
    sync_max = int(cfg["sync_max_records"])
    session_days = int(cfg["session_retention_days"])

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()

        # 1. Audit logs: age-based then count-cap
        cursor.execute(
            """
            DELETE FROM public.audit_logs
            WHERE "timestamp" < NOW() - (%s * INTERVAL '1 day')
            """,
            (audit_days,),
        )
        audit_deleted = cursor.rowcount

        cursor.execute(
            """
            DELETE FROM public.audit_logs
            WHERE id NOT IN (
                SELECT id FROM public.audit_logs
                ORDER BY id DESC
                LIMIT %s
            )
            """,
            (audit_max,),
        )
        audit_deleted += cursor.rowcount

        # 2. Sync history: age-based then count-cap (never delete active 'running' jobs)
        cursor.execute(
            """
            DELETE FROM public.sync_history
            WHERE status <> 'running'
              AND started_at < NOW() - (%s * INTERVAL '1 day')
            """,
            (sync_days,),
        )
        sync_deleted = cursor.rowcount

        cursor.execute(
            """
            DELETE FROM public.sync_history
            WHERE status <> 'running'
              AND id NOT IN (
                  SELECT id FROM public.sync_history
                  ORDER BY started_at DESC, id DESC
                  LIMIT %s
              )
            """,
            (sync_max,),
        )
        sync_deleted += cursor.rowcount

        # 3. Expired / revoked user_sessions (cascades to refresh_tokens)
        cursor.execute(
            """
            DELETE FROM public.user_sessions
            WHERE (status IN ('revoked', 'expired') OR expires_at < NOW())
              AND COALESCE(revoked_at, expires_at) < NOW() - (%s * INTERVAL '1 day')
            """,
            (session_days,),
        )
        sessions_deleted = cursor.rowcount

        # 4. Any remaining expired / revoked refresh_tokens
        cursor.execute(
            """
            DELETE FROM public.refresh_tokens
            WHERE (revoked_at IS NOT NULL OR expires_at < NOW())
              AND COALESCE(revoked_at, expires_at) < NOW() - (%s * INTERVAL '1 day')
            """,
            (session_days,),
        )
        refresh_tokens_deleted = cursor.rowcount

        summary = {
            "audit_deleted": audit_deleted,
            "sync_deleted": sync_deleted,
            "sessions_deleted": sessions_deleted,
            "refresh_tokens_deleted": refresh_tokens_deleted,
            "total_deleted": (
                audit_deleted + sync_deleted + sessions_deleted + refresh_tokens_deleted
            ),
        }

        cursor.execute(
            """
            INSERT INTO public.log_retention_settings (
                id, auto_clear_enabled, clear_interval_hours,
                audit_retention_days, audit_max_records,
                sync_retention_days, sync_max_records,
                session_retention_days,
                last_cleared_at, last_clear_summary
            )
            VALUES (1, %s, %s, %s, %s, %s, %s, %s, CURRENT_TIMESTAMP, %s::jsonb)
            ON CONFLICT (id) DO UPDATE SET
                last_cleared_at = CURRENT_TIMESTAMP,
                last_clear_summary = EXCLUDED.last_clear_summary
            RETURNING last_cleared_at
            """,
            (
                cfg["auto_clear_enabled"],
                cfg["clear_interval_hours"],
                audit_days,
                audit_max,
                sync_days,
                sync_max,
                session_days,
                json.dumps(summary),
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return {
            **summary,
            "cleared_at": row["last_cleared_at"] if row else None,
        }
    finally:
        conn.close()
