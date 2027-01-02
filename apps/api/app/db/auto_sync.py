"""Database operations for auto-sync schedule and encrypted portal credentials."""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from .engine import ensure_db_initialized, get_session_context, normalize_row
from .models.sync import AutoSyncSettings
from .security import decrypt_portal_password, encrypt_portal_password

_DEFAULT_AUTO_SYNC_SETTINGS: dict[str, Any] = {
    "enabled": False,
    "scope": "all",
    "interval_minutes": 60,
    "portal_username": "",
    "has_password": False,
    "last_run_at": None,
    "updated_at": None,
}


async def get_auto_sync_settings(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns public auto-sync configuration without exposing the stored password."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        res = await s.execute(
            select(
                AutoSyncSettings.enabled,
                AutoSyncSettings.scope,
                AutoSyncSettings.interval_minutes,
                AutoSyncSettings.portal_username,
                AutoSyncSettings.portal_password_enc,
                AutoSyncSettings.last_run_at,
                AutoSyncSettings.updated_at,
            ).where(AutoSyncSettings.id == 1)
        )
        row = res.mappings().first()
        if not row:
            return dict(_DEFAULT_AUTO_SYNC_SETTINGS)
        norm = normalize_row(row)
        return {
            "enabled": bool(norm["enabled"]),
            "scope": norm["scope"] or "all",
            "interval_minutes": int(norm["interval_minutes"] or 60),
            "portal_username": norm["portal_username"] or "",
            "has_password": bool(norm.get("portal_password_enc")),
            "last_run_at": norm.get("last_run_at"),
            "updated_at": norm.get("updated_at"),
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_auto_sync_credentials(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Internal helper returning decrypted portal credentials for the scheduler."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        res = await s.execute(
            select(
                AutoSyncSettings.enabled,
                AutoSyncSettings.scope,
                AutoSyncSettings.interval_minutes,
                AutoSyncSettings.portal_username,
                AutoSyncSettings.portal_password_enc,
                AutoSyncSettings.last_run_at,
            ).where(AutoSyncSettings.id == 1)
        )
        row = res.mappings().first()
        if not row:
            return None
        norm = normalize_row(row)
        password = decrypt_portal_password(norm.get("portal_password_enc"))
        return {
            "enabled": bool(norm["enabled"]),
            "scope": norm["scope"] or "all",
            "interval_minutes": int(norm["interval_minutes"] or 60),
            "portal_username": (norm["portal_username"] or "").strip(),
            "portal_password": password or "",
            "last_run_at": norm.get("last_run_at"),
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def upsert_auto_sync_settings(
    *,
    enabled: bool,
    scope: str,
    interval_minutes: int,
    portal_username: str,
    portal_password: str | None,
    clear_credentials: bool = False,
    updated_by: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Saves auto-sync configuration, preserving existing password when omitted."""
    await ensure_db_initialized(dsn)
    effective_enabled = False if clear_credentials else enabled
    clean_username = "" if clear_credentials else (portal_username or "").strip()
    encrypted_pw = (
        None
        if clear_credentials
        else (
            encrypt_portal_password(portal_password)
            if portal_password is not None and portal_password != ""
            else None
        )
    )

    stmt = pg_insert(AutoSyncSettings).values(
        id=1,
        enabled=effective_enabled,
        scope=scope,
        interval_minutes=interval_minutes,
        portal_username=clean_username,
        portal_password_enc=encrypted_pw,
        updated_by=updated_by,
    )
    pw_update = (
        None
        if clear_credentials
        else func.coalesce(
            stmt.excluded.portal_password_enc, AutoSyncSettings.portal_password_enc
        )
    )
    upsert_stmt = stmt.on_conflict_do_update(
        index_elements=[AutoSyncSettings.id],
        set_={
            "enabled": stmt.excluded.enabled,
            "scope": stmt.excluded.scope,
            "interval_minutes": stmt.excluded.interval_minutes,
            "portal_username": stmt.excluded.portal_username,
            "portal_password_enc": pw_update,
            "updated_by": stmt.excluded.updated_by,
        },
    ).returning(
        AutoSyncSettings.enabled,
        AutoSyncSettings.scope,
        AutoSyncSettings.interval_minutes,
        AutoSyncSettings.portal_username,
        AutoSyncSettings.portal_password_enc,
        AutoSyncSettings.last_run_at,
        AutoSyncSettings.updated_at,
    )

    async def _run(s: AsyncSession) -> dict[str, Any]:
        row = (await s.execute(upsert_stmt)).mappings().one()
        norm = normalize_row(row)
        return {
            "enabled": bool(norm["enabled"]),
            "scope": norm["scope"] or "all",
            "interval_minutes": int(norm["interval_minutes"] or 60),
            "portal_username": norm["portal_username"] or "",
            "has_password": bool(norm.get("portal_password_enc")),
            "last_run_at": norm.get("last_run_at"),
            "updated_at": norm.get("updated_at"),
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        result = await _run(s)
        await s.commit()
        return result


async def mark_auto_sync_last_run(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> None:
    """Updates last_run_at timestamp for the singleton auto-sync configuration."""
    await ensure_db_initialized(dsn)
    stmt = (
        update(AutoSyncSettings)
        .where(AutoSyncSettings.id == 1)
        .values(last_run_at=func.current_timestamp())
    )
    if session is not None:
        await session.execute(stmt)
        return
    async with get_session_context(dsn) as s:
        await s.execute(stmt)
        await s.commit()
