"""Authentication, sessions, and refresh tokens via SQLAlchemy 2.0 Async ORM."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from werkzeug.security import check_password_hash

from .common import _clean_text, _coerce_uuid_str
from .engine import ensure_db_initialized, get_session_context, normalize_row
from .models.auth import RefreshToken, UserSession
from .models.master import SystemUser


def _parse_utc_datetime(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return (
            value.astimezone(UTC)
            if value.tzinfo is not None
            else value.replace(tzinfo=UTC)
        )
    dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    return dt.astimezone(UTC) if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def is_expired(value: str | datetime | None, *, now: datetime | None = None) -> bool:
    """Returns True when a timestamp is missing or at/before the current UTC time."""
    if value is None:
        return True
    try:
        dt = _parse_utc_datetime(value)
    except ValueError:
        return True
    ref = now or datetime.now(UTC)
    return dt <= ref


async def authenticate_user(
    username: str,
    password: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Verifies username and password. Returns user dict or None."""
    await ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    if not uname or not password:
        return None

    async def _run(s: AsyncSession) -> SystemUser | None:
        res = await s.execute(select(SystemUser).where(SystemUser.username == uname))
        return res.scalar_one_or_none()

    if session is not None:
        user = await _run(session)
    else:
        async with get_session_context(dsn) as s:
            user = await _run(s)

    if not user or not user.is_active:
        return None
    if not check_password_hash(user.password_hash, password):
        return None

    created_at = user.created_at
    if created_at is not None:
        dt = (
            created_at.astimezone(UTC)
            if created_at.tzinfo is not None
            else created_at.replace(tzinfo=UTC)
        )
        created_at_val: str | None = dt.isoformat()
    else:
        created_at_val = None

    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name or "",
        "role": user.role,
        "must_change_password": bool(user.must_change_password),
        "is_active": bool(user.is_active),
        "created_at": created_at_val,
    }


async def create_session(
    session_id: str,
    user_id: int,
    device_info: str,
    expires_at: str | datetime,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> None:
    """Inserts a new session into user_sessions (expires_at interpreted in UTC)."""
    sid = uuid.UUID(_coerce_uuid_str(session_id))
    exp_dt = _parse_utc_datetime(expires_at)
    min_exp = datetime.now(UTC) + timedelta(minutes=1)
    safe_exp = max(exp_dt, min_exp)

    async def _run(s: AsyncSession) -> None:
        s.add(
            UserSession(
                id=sid,
                user_id=user_id,
                device_info=_clean_text(device_info),
                status="active",
                expires_at=safe_exp,
            )
        )
        await s.flush()

    if session is not None:
        await _run(session)
        return
    async with get_session_context(dsn) as s:
        await _run(s)
        await s.commit()


async def get_session(
    session_id: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Fetches a session by UUID session ID."""
    sid = uuid.UUID(_coerce_uuid_str(session_id))

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        res = await s.execute(
            select(
                UserSession.id,
                UserSession.user_id,
                UserSession.device_info,
                UserSession.status,
                UserSession.created_at,
                UserSession.expires_at,
                UserSession.revoked_at,
            ).where(UserSession.id == sid)
        )
        row = res.mappings().first()
        return normalize_row(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def revoke_session(
    session_id: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Revokes a session and all its active refresh tokens."""
    sid = uuid.UUID(_coerce_uuid_str(session_id))

    async def _run(s: AsyncSession) -> bool:
        res = await s.execute(
            update(UserSession)
            .where(UserSession.id == sid, UserSession.status == "active")
            .values(status="revoked", revoked_at=func.current_timestamp())
        )
        affected = int(res.rowcount or 0)
        await s.execute(
            update(RefreshToken)
            .where(RefreshToken.session_id == sid, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=func.current_timestamp())
        )
        return affected > 0

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        revoked = await _run(s)
        await s.commit()
        return revoked


async def revoke_other_user_sessions(
    user_id: int,
    exclude_session_id: str | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Revokes all active sessions (and their refresh tokens) for a user except the current session."""

    async def _run(s: AsyncSession) -> int:
        sess_stmt = update(UserSession).where(
            UserSession.user_id == user_id,
            UserSession.status == "active",
        )
        if exclude_session_id:
            exclude_sid = uuid.UUID(_coerce_uuid_str(exclude_session_id))
            sess_stmt = sess_stmt.where(UserSession.id != exclude_sid)
        res = await s.execute(
            sess_stmt.values(
                status="revoked", revoked_at=func.current_timestamp()
            ).returning(UserSession.id)
        )
        revoked_ids = list(res.scalars().all())
        if revoked_ids:
            await s.execute(
                update(RefreshToken)
                .where(
                    RefreshToken.session_id.in_(revoked_ids),
                    RefreshToken.revoked_at.is_(None),
                )
                .values(revoked_at=func.current_timestamp())
            )
        return len(revoked_ids)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        count = await _run(s)
        await s.commit()
        return count


async def save_refresh_token(
    session_id: str,
    token_hash: str,
    expires_at: str | datetime,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Inserts a new refresh token record."""
    sid = uuid.UUID(_coerce_uuid_str(session_id))
    exp_dt = _parse_utc_datetime(expires_at)

    async def _run(s: AsyncSession) -> int:
        rt = RefreshToken(
            session_id=sid,
            token_hash=token_hash.lower(),
            expires_at=exp_dt,
        )
        s.add(rt)
        await s.flush()
        return int(rt.id)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        new_id = await _run(s)
        await s.commit()
        return new_id


async def get_refresh_token(
    token_hash: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Fetches a refresh token by its SHA-256 hash."""

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        res = await s.execute(
            select(
                RefreshToken.id,
                RefreshToken.session_id,
                RefreshToken.token_hash,
                RefreshToken.created_at,
                RefreshToken.expires_at,
                RefreshToken.revoked_at,
                RefreshToken.replaced_by_token_id,
            ).where(RefreshToken.token_hash == token_hash.lower())
        )
        row = res.mappings().first()
        return normalize_row(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_refresh_token_for_update(
    token_hash: str,
    session: AsyncSession,
) -> dict[str, Any] | None:
    """Fetches and row-locks a refresh token inside an active transaction."""
    res = await session.execute(
        select(
            RefreshToken.id,
            RefreshToken.session_id,
            RefreshToken.token_hash,
            RefreshToken.created_at,
            RefreshToken.expires_at,
            RefreshToken.revoked_at,
            RefreshToken.replaced_by_token_id,
        )
        .where(RefreshToken.token_hash == token_hash.lower())
        .with_for_update()
    )
    row = res.mappings().first()
    return normalize_row(row) if row else None


async def revoke_refresh_token(
    token_id: int,
    replaced_by_token_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Marks a refresh token as revoked, optionally linking to its replacement token."""

    async def _run(s: AsyncSession) -> bool:
        res = await s.execute(
            update(RefreshToken)
            .where(RefreshToken.id == token_id)
            .values(
                revoked_at=func.current_timestamp(),
                replaced_by_token_id=replaced_by_token_id,
            )
        )
        return int(res.rowcount or 0) > 0

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        revoked = await _run(s)
        await s.commit()
        return revoked
