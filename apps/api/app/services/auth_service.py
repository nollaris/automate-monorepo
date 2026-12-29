"""HTTP-independent authentication, session, and password service."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from .. import database as db
from ..core.config import get_settings
from ..core.exceptions import AuthenticationError, ValidationError
from ..db import auth as auth_db
from ..db.engine import get_session_context
from ..dependencies import (
    create_access_token,
    create_refresh_token,
    hash_token,
    verify_jwt_token,
)
from ..schemas.auth import TokenData, UserInfo


def build_user_info(user: dict[str, Any]) -> UserInfo:
    """Maps a database user row to the public UserInfo schema."""
    return UserInfo(
        id=user["id"],
        username=user["username"],
        full_name=user.get("full_name"),
        role=user["role"],
        must_change_password=bool(user["must_change_password"]),
        is_active=bool(user["is_active"]),
        created_at=user.get("created_at"),
    )


def _issue_token_pair(
    user: dict[str, Any],
    session_id: str,
    *,
    refresh_expires_delta: timedelta | None = None,
) -> tuple[str, str]:
    access_token = create_access_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "sid": session_id,
        }
    )
    refresh_token = create_refresh_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "sid": session_id,
        },
        expires_delta=refresh_expires_delta,
    )
    return access_token, refresh_token


def _session_expiry_dt() -> datetime:
    settings = get_settings()
    return datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)


async def login_user(
    username: str,
    password: str,
    *,
    device_info: str = "",
) -> TokenData:
    """Authenticates a user, creates a session + refresh token, and logs the event."""
    clean_username = username.strip()
    user = await db.authenticate_user(clean_username, password)
    if not user:
        await db.record_audit_log(
            action="AUTH_LOGIN_FAILED",
            username=clean_username,
            target_type="auth",
            details="Failed login attempt: invalid credentials or inactive account",
            status="failed",
        )
        raise AuthenticationError(
            "Invalid username or password, or account is disabled"
        )

    session_id = str(uuid.uuid4())
    expires_at = _session_expiry_dt()
    await db.create_session(
        session_id=session_id,
        user_id=user["id"],
        device_info=device_info,
        expires_at=expires_at,
    )

    access_token, refresh_token = _issue_token_pair(user, session_id)
    await db.save_refresh_token(
        session_id=session_id,
        token_hash=hash_token(refresh_token),
        expires_at=expires_at,
    )

    await db.record_audit_log(
        action="AUTH_LOGIN",
        user_id=user["id"],
        username=user["username"],
        role=user["role"],
        target_type="user",
        target_id=str(user["id"]),
        details=f"User signed in via session {session_id[:8]}",
        status="success",
    )

    return TokenData(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=build_user_info(user),
    )


async def refresh_session_tokens(token: str | None) -> TokenData:
    """Atomically rotates a refresh token with row locking, reuse detection, and expiry checks."""
    if not token:
        raise AuthenticationError("Refresh token not found. Please sign in again.")

    token_data = verify_jwt_token(token, expected_type="refresh", raise_app_error=True)
    user_id = token_data.get("user_id")
    sid = token_data.get("sid")
    token_hash = hash_token(token)
    now = datetime.now(UTC)

    async with get_session_context() as tx:
        stored_rt = await auth_db.get_refresh_token_for_update(token_hash, tx)
        if not stored_rt:
            if sid:
                await auth_db.revoke_session(str(sid), session=tx)
                await tx.commit()
            raise AuthenticationError(
                "Invalid or revoked refresh token. Session has been revoked."
            )

        if sid and str(sid) != str(stored_rt["session_id"]):
            await auth_db.revoke_session(str(stored_rt["session_id"]), session=tx)
            await tx.commit()
            raise AuthenticationError(
                "Invalid refresh token session binding. Session has been revoked."
            )

        if stored_rt.get("revoked_at") or stored_rt.get("replaced_by_token_id"):
            await auth_db.revoke_session(str(stored_rt["session_id"]), session=tx)
            await tx.commit()
            raise AuthenticationError(
                "Invalid or revoked refresh token. Session has been revoked."
            )

        if auth_db.is_expired(stored_rt.get("expires_at"), now=now):
            await auth_db.revoke_refresh_token(int(stored_rt["id"]), session=tx)
            await tx.commit()
            raise AuthenticationError(
                "Refresh token has expired. Please sign in again."
            )

        session_id = str(stored_rt["session_id"])
        session_row = await auth_db.get_session(session_id, session=tx)
        if (
            not session_row
            or session_row.get("status") != "active"
            or session_row.get("revoked_at")
            or auth_db.is_expired(session_row.get("expires_at"), now=now)
        ):
            raise AuthenticationError(
                "Session has been revoked or expired. Please sign in again."
            )

        user = await db.get_user_by_id(user_id, session=tx)
        if not user or not user.get("is_active"):
            raise AuthenticationError("Account is disabled or user not found")

        # Fixed session lifetime: never issue a refresh token that outlives user_sessions.expires_at
        session_expires_at = auth_db._parse_utc_datetime(session_row["expires_at"])
        remaining = session_expires_at - now
        if remaining.total_seconds() <= 0:
            raise AuthenticationError("Session has expired. Please sign in again.")

        new_access_token, new_refresh_token = _issue_token_pair(
            user, session_id, refresh_expires_delta=remaining
        )
        new_rt_id = await auth_db.save_refresh_token(
            session_id=session_id,
            token_hash=hash_token(new_refresh_token),
            expires_at=session_expires_at,
            session=tx,
        )
        await auth_db.revoke_refresh_token(
            int(stored_rt["id"]), replaced_by_token_id=new_rt_id, session=tx
        )
        await tx.commit()

    return TokenData(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        user=build_user_info(user),
    )


async def logout_session(
    *,
    access_token: str | None = None,
    refresh_token: str | None = None,
) -> None:
    """Revokes the active session best-effort from access or refresh token and logs actor info."""
    sid: str | None = None
    actor_user_id: int | None = None
    actor_username = ""
    actor_role = ""

    if access_token:
        try:
            payload = verify_jwt_token(access_token, expected_type="access")
            sid = payload.get("sid")
            actor_user_id = payload.get("user_id")
            actor_username = str(payload.get("username") or "")
            actor_role = str(payload.get("role") or "")
        except Exception:
            pass

    if refresh_token:
        if not sid or not actor_username:
            try:
                payload = verify_jwt_token(refresh_token, expected_type="refresh")
                sid = sid or payload.get("sid")
                actor_user_id = actor_user_id or payload.get("user_id")
                actor_username = actor_username or str(payload.get("username") or "")
            except Exception:
                pass
        if not sid:
            stored = await db.get_refresh_token(hash_token(refresh_token))
            if stored:
                sid = str(stored.get("session_id") or "")

    if sid:
        await db.revoke_session(sid)

    await db.record_audit_log(
        action="AUTH_LOGOUT",
        user_id=actor_user_id,
        username=actor_username,
        role=actor_role,
        target_type="session",
        target_id=sid or "",
        details="User signed out",
        status="success",
    )


async def change_user_password(
    current_user: dict[str, Any], new_password: str, confirm_password: str
) -> None:
    """Validates and updates password, clears must_change_password, and revokes other sessions."""
    if len(new_password) < 8:
        raise ValidationError("New password must be at least 8 characters long")
    if new_password != confirm_password:
        raise ValidationError("New password and confirmation password do not match")

    await db.update_user_password(
        current_user["id"], new_password, clear_must_change=True
    )
    revoked_others = await auth_db.revoke_other_user_sessions(
        int(current_user["id"]),
        exclude_session_id=current_user.get("session_id"),
    )
    await db.record_audit_log(
        action="AUTH_CHANGE_PASSWORD",
        user_id=current_user["id"],
        username=current_user["username"],
        role=current_user["role"],
        target_type="user",
        target_id=str(current_user["id"]),
        details={
            "message": "Password successfully changed",
            "revoked_other_sessions": revoked_others,
        },
        status="success",
    )
