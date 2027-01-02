"""Audit log persistence via SQLAlchemy 2.0 Async ORM."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from .common import _clean_text
from .engine import get_session_context, normalize_row
from .models.audit import AuditLog
from .models.master import SystemUser


async def record_audit_log(
    action: str,
    user_id: int | None = None,
    username: str = "",
    role: str = "",
    target_type: str = "",
    target_id: str = "",
    details: str | dict[str, Any] = "",
    status: str = "success",
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Records an audit log entry in PostgreSQL using JSONB details."""
    details_obj: dict[str, Any] | list[Any] | None = None
    if isinstance(details, (dict, list)):
        details_obj = details
    elif details is not None:
        text_val = _clean_text(details)
        if text_val is not None:
            try:
                parsed = json.loads(text_val)
                details_obj = (
                    parsed
                    if isinstance(parsed, (dict, list))
                    else {"message": text_val}
                )
            except Exception:
                details_obj = {"message": text_val}

    async def _run(s: AsyncSession) -> int:
        safe_uid = user_id
        if safe_uid is not None:
            exists = await s.execute(
                select(SystemUser.id).where(SystemUser.id == safe_uid)
            )
            if exists.scalar_one_or_none() is None:
                safe_uid = None

        entry = AuditLog(
            user_id=safe_uid,
            username=_clean_text(username),
            role=_clean_text(role),
            action=action.strip(),
            target_type=_clean_text(target_type),
            target_id=_clean_text(target_id),
            details=details_obj,
            status="failed" if status == "failed" else "success",
        )
        s.add(entry)
        await s.flush()
        return int(entry.id)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        new_id = await _run(s)
        await s.commit()
        return new_id


async def get_audit_logs(
    page: int = 1,
    limit: int = 50,
    action: str | None = None,
    username: str | None = None,
    search: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Returns paginated audit logs with JSONB details serialized cleanly for API consumers."""

    async def _run(s: AsyncSession) -> tuple[list[dict[str, Any]], int]:
        conditions: list[Any] = []
        if action:
            conditions.append(AuditLog.action == action)
        if username:
            conditions.append(AuditLog.username == username)
        if start_date:
            conditions.append(
                text(
                    "\"timestamp\" >= (CAST(:start_date AS text) || ' 00:00:00')::timestamp AT TIME ZONE 'Asia/Bangkok'"
                ).bindparams(start_date=start_date)
            )
        if end_date:
            conditions.append(
                text(
                    "\"timestamp\" <= (CAST(:end_date AS text) || ' 23:59:59')::timestamp AT TIME ZONE 'Asia/Bangkok'"
                ).bindparams(end_date=end_date)
            )
        if search:
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    AuditLog.action.ilike(term),
                    func.coalesce(AuditLog.username, "").ilike(term),
                    func.coalesce(AuditLog.target_type, "").ilike(term),
                    func.coalesce(AuditLog.target_id, "").ilike(term),
                    func.coalesce(text("details::text"), "").ilike(term),
                )
            )

        count_stmt = select(func.count()).select_from(AuditLog)
        if conditions:
            count_stmt = count_stmt.where(*conditions)
        total = int((await s.execute(count_stmt)).scalar_one())

        offset = max(0, (page - 1) * limit)
        data_stmt = (
            select(
                AuditLog.id,
                AuditLog.timestamp.label("timestamp"),
                AuditLog.user_id,
                func.coalesce(AuditLog.username, "").label("username"),
                func.coalesce(AuditLog.role, "").label("role"),
                AuditLog.action,
                func.coalesce(AuditLog.target_type, "").label("target_type"),
                func.coalesce(AuditLog.target_id, "").label("target_id"),
                func.coalesce(text("details::text"), "").label("details"),
                AuditLog.status,
            )
            .order_by(AuditLog.id.desc())
            .limit(limit)
            .offset(offset)
        )
        if conditions:
            data_stmt = data_stmt.where(*conditions)

        rows = (await s.execute(data_stmt)).mappings().all()
        return [normalize_row(r) for r in rows], total

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_audit_log_by_id(
    log_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Returns a single audit log event by ID, or None if not found."""
    stmt = select(
        AuditLog.id,
        AuditLog.timestamp.label("timestamp"),
        AuditLog.user_id,
        func.coalesce(AuditLog.username, "").label("username"),
        func.coalesce(AuditLog.role, "").label("role"),
        AuditLog.action,
        func.coalesce(AuditLog.target_type, "").label("target_type"),
        func.coalesce(AuditLog.target_id, "").label("target_id"),
        func.coalesce(text("details::text"), "").label("details"),
        AuditLog.status,
    ).where(AuditLog.id == log_id)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt)).mappings().first()
        return normalize_row(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def clear_audit_logs(
    older_than_days: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Clears audit logs, optionally older than a given number of days."""

    async def _run(s: AsyncSession) -> int:
        if older_than_days is not None and older_than_days > 0:
            res = await s.execute(
                text(
                    """
                    DELETE FROM public.audit_logs
                    WHERE "timestamp" < NOW() - (:days * INTERVAL '1 day')
                    """
                ),
                {"days": older_than_days},
            )
        else:
            res = await s.execute(delete(AuditLog))
        return int(res.rowcount or 0)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted
