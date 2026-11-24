"""HTTP-independent authentication, session, and password service."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from .. import database as db
from ..config import REFRESH_TOKEN_EXPIRE_DAYS
from ..core.exceptions import AuthenticationError, ValidationError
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


def _issue_token_pair(user: dict[str, Any], session_id: str) -> tuple[str, str]:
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
        }
    )
    return access_token, refresh_token


def _session_expiry_str() -> str:
    return (datetime.now(UTC) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)).strftime(
        "%Y-%m-%d %H:%M:%S"
    )


def login_user(
    username: str,
    password: str,
    *,
    device_info: str = "",
    client_ip: str = "",
) -> TokenData:
    """Authenticates a user, creates a session + refresh token, and logs the event."""
    clean_username = username.strip()
    user = db.authenticate_user(clean_username, password)
    if not user:
        db.record_audit_log(
            action="AUTH_LOGIN_FAILED",
            username=clean_username,
            target_type="auth",
            details="Failed login attempt: invalid credentials or inactive account",
            ip_address=client_ip,
            status="failed",
        )
        raise AuthenticationError(
            "Invalid username or password, or account is disabled"
        )

    session_id = str(uuid.uuid4())
    expires_at = _session_expiry_str()
    db.create_session(
        session_id=session_id,
        user_id=user["id"],
        device_info=device_info,
        expires_at=expires_at,
    )

    access_token, refresh_token = _issue_token_pair(user, session_id)
    db.save_refresh_token(
        session_id=session_id,
        token_hash=hash_token(refresh_token),
        expires_at=expires_at,
    )

    db.record_audit_log(
        action="AUTH_LOGIN",
        user_id=user["id"],
        username=user["username"],
        role=user["role"],
        target_type="user",
        target_id=str(user["id"]),
        details=f"User signed in via session {session_id[:8]}",
        ip_address=client_ip,
        status="success",
    )

    return TokenData(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=build_user_info(user),
    )


def refresh_session_tokens(token: str | None) -> TokenData:
    """Rotates a refresh token with reuse detection and session validation."""
    if not token:
        raise AuthenticationError("Refresh token not found. Please sign in again.")

    token_data = verify_jwt_token(token, expected_type="refresh")
    user_id = token_data.get("user_id")
    sid = token_data.get("sid")

    stored_rt = db.get_refresh_token(hash_token(token))
    if (
        not stored_rt
        or stored_rt.get("revoked_at")
        or stored_rt.get("replaced_by_token_id")
    ):
        target_sid = sid or (stored_rt["session_id"] if stored_rt else None)
        if target_sid:
            db.revoke_session(target_sid)
        raise AuthenticationError(
            "Invalid or revoked refresh token. Session has been revoked."
        )

    session_id = stored_rt["session_id"]
    session = db.get_session(session_id)
    if not session or session.get("status") != "active" or session.get("revoked_at"):
        raise AuthenticationError(
            "Session has been revoked or expired. Please sign in again."
        )

    user = db.get_user_by_id(user_id)
    if not user or not user.get("is_active"):
        raise AuthenticationError("Account is disabled or user not found")

    new_access_token, new_refresh_token = _issue_token_pair(user, session_id)
    new_rt_id = db.save_refresh_token(
        session_id=session_id,
        token_hash=hash_token(new_refresh_token),
        expires_at=_session_expiry_str(),
    )
    db.revoke_refresh_token(stored_rt["id"], replaced_by_token_id=new_rt_id)

    return TokenData(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        user=build_user_info(user),
    )


def logout_session(
    *,
    access_token: str | None = None,
    refresh_token: str | None = None,
    client_ip: str = "",
) -> None:
    """Revokes the active session best-effort from access or refresh token and logs logout."""
    sid = None
    if access_token:
        try:
            sid = verify_jwt_token(access_token, expected_type="access").get("sid")
        except Exception:
            pass

    if not sid and refresh_token:
        try:
            sid = verify_jwt_token(refresh_token, expected_type="refresh").get("sid")
        except Exception:
            pass
        if not sid:
            stored = db.get_refresh_token(hash_token(refresh_token))
            if stored:
                sid = stored.get("session_id")

    if sid:
        db.revoke_session(sid)

    db.record_audit_log(
        action="AUTH_LOGOUT",
        target_type="session",
        target_id=sid or "",
        details="User signed out",
        ip_address=client_ip,
        status="success",
    )


def change_user_password(
    current_user: dict[str, Any], new_password: str, confirm_password: str
) -> None:
    """Validates and updates the current user's password, clearing must_change_password."""
    if len(new_password) < 8:
        raise ValidationError("New password must be at least 8 characters long")
    if new_password != confirm_password:
        raise ValidationError("New password and confirmation password do not match")

    db.update_user_password(current_user["id"], new_password, clear_must_change=True)
    db.record_audit_log(
        action="AUTH_CHANGE_PASSWORD",
        user_id=current_user["id"],
        username=current_user["username"],
        role=current_user["role"],
        target_type="user",
        target_id=str(current_user["id"]),
        details="Password successfully changed",
        status="success",
    )
