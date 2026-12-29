"""Sync history persistence and database statistics via SQLAlchemy 2.0 Async."""

from __future__ import annotations

from typing import Any

from sqlalchemy import delete, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from .common import _clean_text, _coerce_uuid_str
from .engine import _mask_dsn, _resolve_dsn, get_session_context, normalize_row
from .models.audit import AuditLog
from .models.auth import UserSession
from .models.master import SystemUser
from .models.requests import UserRequest
from .models.sync import SyncHistory


async def record_sync_history(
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
    session: AsyncSession | None = None,
) -> None:
    """Inserts or updates a sync job in PostgreSQL sync_history table (UUID PK)."""
    job_uuid = _coerce_uuid_str(job_id)
    logs_str = "\n".join(logs) if isinstance(logs, list) else (logs or "")
    safe_actor = _clean_text(triggered_by)

    async def _run(s: AsyncSession) -> None:
        actor_user_id: int | None = None
        if safe_actor:
            res = await s.execute(
                select(SystemUser.id).where(
                    SystemUser.username == func.lower(safe_actor)
                )
            )
            actor_user_id = res.scalar_one_or_none()

        await s.execute(
            text(
                """
                INSERT INTO public.sync_history (
                    id, scope, source, status, records_count, message,
                    triggered_by_user_id, triggered_by, started_at, finished_at, logs
                )
                VALUES (
                    CAST(:job_id AS uuid),
                    :scope,
                    :source,
                    :status,
                    :records_count,
                    :message,
                    :actor_user_id,
                    :triggered_by,
                    COALESCE((CAST(:started_at AS text)::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP),
                    CASE
                        WHEN CAST(:finished_at AS text) IS NOT NULL THEN GREATEST(
                            (CAST(:finished_at AS text)::timestamp AT TIME ZONE 'Asia/Bangkok'),
                            COALESCE((CAST(:started_at AS text)::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP)
                        )
                        ELSE NULL
                    END,
                    :logs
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
                """
            ),
            {
                "job_id": job_uuid,
                "scope": scope if scope in ("all", "paolo", "phyathai") else "all",
                "source": source if source in ("manual", "auto") else "manual",
                "status": status
                if status in ("queued", "running", "completed", "error", "cancelled")
                else "error",
                "records_count": max(0, int(records_count or 0)),
                "message": _clean_text(message),
                "actor_user_id": actor_user_id,
                "triggered_by": safe_actor,
                "started_at": started_at,
                "finished_at": finished_at,
                "logs": _clean_text(logs_str),
            },
        )

    if session is not None:
        await _run(session)
        return
    async with get_session_context(dsn) as s:
        await _run(s)
        await s.commit()


async def get_sync_history(
    limit: int = 30,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Fetches recent sync history ordered by started_at DESC."""
    stmt = (
        select(
            SyncHistory.id,
            SyncHistory.scope,
            SyncHistory.source,
            SyncHistory.status,
            SyncHistory.records_count,
            func.coalesce(SyncHistory.message, "").label("message"),
            func.coalesce(SyncHistory.triggered_by, "").label("triggered_by"),
            func.coalesce(SyncHistory.started_at, SyncHistory.queued_at).label(
                "started_at"
            ),
            SyncHistory.finished_at,
            func.coalesce(SyncHistory.logs, "").label("logs"),
        )
        .order_by(
            func.coalesce(SyncHistory.started_at, SyncHistory.queued_at).desc(),
            SyncHistory.id.desc(),
        )
        .limit(limit)
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = (await s.execute(stmt)).mappings().all()
        return [normalize_row(r) for r in rows]

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_sync_history_item(
    job_id: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Fetches a single sync history record by ID."""
    job_uuid = _coerce_uuid_str(job_id)
    stmt = select(
        SyncHistory.id,
        SyncHistory.scope,
        SyncHistory.source,
        SyncHistory.status,
        SyncHistory.records_count,
        func.coalesce(SyncHistory.message, "").label("message"),
        func.coalesce(SyncHistory.triggered_by, "").label("triggered_by"),
        func.coalesce(SyncHistory.started_at, SyncHistory.queued_at).label(
            "started_at"
        ),
        SyncHistory.finished_at,
        func.coalesce(SyncHistory.logs, "").label("logs"),
    ).where(SyncHistory.id == text("CAST(:job_id AS uuid)").bindparams(job_id=job_uuid))

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt)).mappings().first()
        return normalize_row(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def clear_sync_history(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Clears all records in sync_history."""

    async def _run(s: AsyncSession) -> int:
        res = await s.execute(delete(SyncHistory))
        return int(res.rowcount or 0)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted


async def get_database_stats(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns database record counts and PostgreSQL storage size."""
    effective_dsn = _resolve_dsn(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        requests_count = int(
            (
                await s.execute(select(func.count()).select_from(UserRequest))
            ).scalar_one()
        )
        logs_count = int(
            (await s.execute(select(func.count()).select_from(AuditLog))).scalar_one()
        )
        sync_count = int(
            (
                await s.execute(select(func.count()).select_from(SyncHistory))
            ).scalar_one()
        )
        users_count = int(
            (await s.execute(select(func.count()).select_from(SystemUser))).scalar_one()
        )
        sessions_count = int(
            (
                await s.execute(select(func.count()).select_from(UserSession))
            ).scalar_one()
        )
        size_val = (
            await s.execute(text("SELECT pg_database_size(current_database())"))
        ).scalar_one_or_none()
        return {
            "requests_count": requests_count,
            "logs_count": logs_count,
            "sync_history_count": sync_count,
            "users_count": users_count,
            "sessions_count": sessions_count,
            "db_size_bytes": int(size_val) if size_val is not None else 0,
            "db_dsn": _mask_dsn(effective_dsn),
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(effective_dsn) as s:
        return await _run(s)
