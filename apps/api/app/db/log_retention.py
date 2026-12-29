"""Database operations for log retention policies and automatic database cleanup."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from .engine import ensure_db_initialized, get_session_context, normalize_row
from .models.sync import LogRetentionSettings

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


async def get_log_retention_settings(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns persisted log retention & auto-cleanup configuration."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        res = await s.execute(
            select(
                LogRetentionSettings.auto_clear_enabled,
                LogRetentionSettings.clear_interval_hours,
                LogRetentionSettings.audit_retention_days,
                LogRetentionSettings.audit_max_records,
                LogRetentionSettings.sync_retention_days,
                LogRetentionSettings.sync_max_records,
                LogRetentionSettings.session_retention_days,
                LogRetentionSettings.last_cleared_at,
                LogRetentionSettings.last_clear_summary,
                LogRetentionSettings.updated_at,
            ).where(LogRetentionSettings.id == 1)
        )
        row = res.mappings().first()
        if not row:
            return dict(_DEFAULT_LOG_RETENTION_SETTINGS)
        return _row_to_settings_dict(normalize_row(row))

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def upsert_log_retention_settings(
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
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Creates or updates the singleton log retention configuration."""
    await ensure_db_initialized(dsn)

    stmt = pg_insert(LogRetentionSettings).values(
        id=1,
        auto_clear_enabled=auto_clear_enabled,
        clear_interval_hours=clear_interval_hours,
        audit_retention_days=audit_retention_days,
        audit_max_records=audit_max_records,
        sync_retention_days=sync_retention_days,
        sync_max_records=sync_max_records,
        session_retention_days=session_retention_days,
        updated_by=updated_by,
    )
    upsert_stmt = stmt.on_conflict_do_update(
        index_elements=[LogRetentionSettings.id],
        set_={
            "auto_clear_enabled": stmt.excluded.auto_clear_enabled,
            "clear_interval_hours": stmt.excluded.clear_interval_hours,
            "audit_retention_days": stmt.excluded.audit_retention_days,
            "audit_max_records": stmt.excluded.audit_max_records,
            "sync_retention_days": stmt.excluded.sync_retention_days,
            "sync_max_records": stmt.excluded.sync_max_records,
            "session_retention_days": stmt.excluded.session_retention_days,
            "updated_by": stmt.excluded.updated_by,
        },
    ).returning(
        LogRetentionSettings.auto_clear_enabled,
        LogRetentionSettings.clear_interval_hours,
        LogRetentionSettings.audit_retention_days,
        LogRetentionSettings.audit_max_records,
        LogRetentionSettings.sync_retention_days,
        LogRetentionSettings.sync_max_records,
        LogRetentionSettings.session_retention_days,
        LogRetentionSettings.last_cleared_at,
        LogRetentionSettings.last_clear_summary,
        LogRetentionSettings.updated_at,
    )

    async def _run(s: AsyncSession) -> dict[str, Any]:
        row = (await s.execute(upsert_stmt)).mappings().one()
        return _row_to_settings_dict(normalize_row(row))

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        result = await _run(s)
        await s.commit()
        return result


async def run_log_retention_cleanup(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Prunes audit_logs, sync_history, user_sessions, and refresh_tokens."""
    await ensure_db_initialized(dsn)
    cfg = await get_log_retention_settings(dsn=dsn, session=session)

    audit_days = int(cfg["audit_retention_days"])
    audit_max = int(cfg["audit_max_records"])
    sync_days = int(cfg["sync_retention_days"])
    sync_max = int(cfg["sync_max_records"])
    session_days = int(cfg["session_retention_days"])

    async def _run(s: AsyncSession) -> dict[str, Any]:
        r1 = await s.execute(
            text(
                """
                DELETE FROM public.audit_logs
                WHERE "timestamp" < NOW() - (:days * INTERVAL '1 day')
                """
            ),
            {"days": audit_days},
        )
        audit_deleted = int(r1.rowcount or 0)

        r2 = await s.execute(
            text(
                """
                DELETE FROM public.audit_logs
                WHERE id NOT IN (
                    SELECT id FROM public.audit_logs
                    ORDER BY id DESC
                    LIMIT :max_rows
                )
                """
            ),
            {"max_rows": audit_max},
        )
        audit_deleted += int(r2.rowcount or 0)

        r3 = await s.execute(
            text(
                """
                DELETE FROM public.sync_history
                WHERE status <> 'running'
                  AND started_at < NOW() - (:days * INTERVAL '1 day')
                """
            ),
            {"days": sync_days},
        )
        sync_deleted = int(r3.rowcount or 0)

        r4 = await s.execute(
            text(
                """
                DELETE FROM public.sync_history
                WHERE status <> 'running'
                  AND id NOT IN (
                      SELECT id FROM public.sync_history
                      ORDER BY started_at DESC, id DESC
                      LIMIT :max_rows
                  )
                """
            ),
            {"max_rows": sync_max},
        )
        sync_deleted += int(r4.rowcount or 0)

        r5 = await s.execute(
            text(
                """
                DELETE FROM public.user_sessions
                WHERE (status IN ('revoked', 'expired') OR expires_at < NOW())
                  AND COALESCE(revoked_at, expires_at) < NOW() - (:days * INTERVAL '1 day')
                """
            ),
            {"days": session_days},
        )
        sessions_deleted = int(r5.rowcount or 0)

        r6 = await s.execute(
            text(
                """
                DELETE FROM public.refresh_tokens
                WHERE (revoked_at IS NOT NULL OR expires_at < NOW())
                  AND COALESCE(revoked_at, expires_at) < NOW() - (:days * INTERVAL '1 day')
                """
            ),
            {"days": session_days},
        )
        refresh_tokens_deleted = int(r6.rowcount or 0)

        summary = {
            "audit_deleted": audit_deleted,
            "sync_deleted": sync_deleted,
            "sessions_deleted": sessions_deleted,
            "refresh_tokens_deleted": refresh_tokens_deleted,
            "total_deleted": (
                audit_deleted + sync_deleted + sessions_deleted + refresh_tokens_deleted
            ),
        }

        ins = pg_insert(LogRetentionSettings).values(
            id=1,
            auto_clear_enabled=cfg["auto_clear_enabled"],
            clear_interval_hours=cfg["clear_interval_hours"],
            audit_retention_days=audit_days,
            audit_max_records=audit_max,
            sync_retention_days=sync_days,
            sync_max_records=sync_max,
            session_retention_days=session_days,
            last_cleared_at=func.current_timestamp(),
            last_clear_summary=summary,
        )
        upsert_stmt = ins.on_conflict_do_update(
            index_elements=[LogRetentionSettings.id],
            set_={
                "last_cleared_at": func.current_timestamp(),
                "last_clear_summary": ins.excluded.last_clear_summary,
            },
        ).returning(LogRetentionSettings.last_cleared_at)

        row = (await s.execute(upsert_stmt)).mappings().first()
        cleared_at = normalize_row(row)["last_cleared_at"] if row else None
        return {**summary, "cleared_at": cleared_at}

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        result = await _run(s)
        await s.commit()
        return result
