"""Encrypted password storage and purge operations for urgent requests."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..engine import ensure_db_initialized, get_session_context

logger = logging.getLogger(__name__)


async def set_urgent_password_ciphertext(
    urgent_id: int,
    *,
    ciphertext: bytes,
    key_version: str,
    expires_at: datetime,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        UPDATE public.urgent_requests
        SET password_ciphertext = :ciphertext,
            password_key_version = :key_version,
            password_set_at = CURRENT_TIMESTAMP,
            password_expires_at = :expires_at,
            password_purged_at = NULL
        WHERE id = :urgent_id
        """
    )
    params = {
        "ciphertext": ciphertext,
        "key_version": key_version,
        "expires_at": expires_at,
        "urgent_id": urgent_id,
    }
    if session is not None:
        res = await session.execute(stmt, params)
        return int(res.rowcount or 0) > 0
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt, params)
        await s.commit()
        return int(res.rowcount or 0) > 0


async def get_urgent_password_ciphertext(
    urgent_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT id, password_ciphertext, password_key_version, password_expires_at, password_purged_at
        FROM public.urgent_requests
        WHERE id = :urgent_id
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"urgent_id": urgent_id})).mappings().first()
        return dict(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def purge_urgent_password(
    urgent_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        UPDATE public.urgent_requests
        SET password_ciphertext = NULL,
            password_key_version = NULL,
            password_purged_at = CURRENT_TIMESTAMP
        WHERE id = :urgent_id
          AND password_ciphertext IS NOT NULL
        """
    )
    if session is not None:
        res = await session.execute(stmt, {"urgent_id": urgent_id})
        return int(res.rowcount or 0) > 0
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt, {"urgent_id": urgent_id})
        await s.commit()
        return int(res.rowcount or 0) > 0


async def purge_expired_urgent_passwords(
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        UPDATE public.urgent_requests
        SET password_ciphertext = NULL,
            password_key_version = NULL,
            password_purged_at = CURRENT_TIMESTAMP
        WHERE password_ciphertext IS NOT NULL
          AND password_expires_at IS NOT NULL
          AND password_expires_at <= CURRENT_TIMESTAMP
        """
    )
    if session is not None:
        res = await session.execute(stmt)
        return int(res.rowcount or 0)
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt)
        await s.commit()
        return int(res.rowcount or 0)
