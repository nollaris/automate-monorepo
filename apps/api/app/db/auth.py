"""Authentication, sessions, and refresh tokens."""

from typing import Any

from werkzeug.security import check_password_hash

from .common import (
    _clean_text,
    _coerce_uuid_str,
)
from .connection import ensure_db_initialized, get_db_connection


def authenticate_user(
    username: str, password: str, dsn: str | None = None
) -> dict[str, Any] | None:
    """Verifies username and password. Returns user dict or None."""
    ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    if not uname or not password:
        return None

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, password_hash, full_name, role,
                   must_change_password, is_active, created_at
            FROM public.system_users
            WHERE username = %s
            """,
            (uname,),
        )
        row = cursor.fetchone()
    finally:
        conn.close()

    if not row or not row["is_active"]:
        return None

    if not check_password_hash(row["password_hash"], password):
        return None

    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"] or "",
        "role": row["role"],
        "must_change_password": bool(row["must_change_password"]),
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def create_session(
    session_id: str,
    user_id: int,
    device_info: str,
    expires_at: str,
    dsn: str | None = None,
) -> None:
    """Inserts a new session into user_sessions (expires_at interpreted in UTC)."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            INSERT INTO public.user_sessions (id, user_id, device_info, created_at, expires_at, status)
            VALUES (
                %s::uuid,
                %s,
                %s,
                CURRENT_TIMESTAMP,
                GREATEST((%s::timestamp AT TIME ZONE 'UTC'), CURRENT_TIMESTAMP + INTERVAL '1 minute'),
                'active'
            )
            """,
            (sid, user_id, _clean_text(device_info), expires_at),
        )
        conn.commit()
    finally:
        conn.close()


def get_session(session_id: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches a session by UUID session ID."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute("SELECT * FROM public.user_sessions WHERE id = %s::uuid", (sid,))
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def revoke_session(session_id: str, dsn: str | None = None) -> bool:
    """Revokes a session and all its active refresh tokens."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            UPDATE public.user_sessions
            SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
            WHERE id = %s::uuid AND status = 'active'
            """,
            (sid,),
        )
        affected = cursor.rowcount
        cursor.execute(
            """
            UPDATE public.refresh_tokens
            SET revoked_at = CURRENT_TIMESTAMP
            WHERE session_id = %s::uuid AND revoked_at IS NULL
            """,
            (sid,),
        )
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def save_refresh_token(
    session_id: str,
    token_hash: str,
    expires_at: str,
    dsn: str | None = None,
) -> int:
    """Inserts a new refresh token record."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            INSERT INTO public.refresh_tokens (session_id, token_hash, expires_at)
            VALUES (%s::uuid, %s, (%s::timestamp AT TIME ZONE 'UTC'))
            RETURNING id
            """,
            (sid, token_hash.lower(), expires_at),
        )
        row = cursor.fetchone()
        new_id = row["id"] if row else 0
        conn.commit()
        return new_id
    finally:
        conn.close()


def get_refresh_token(token_hash: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches a refresh token by its SHA-256 hash."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM public.refresh_tokens WHERE token_hash = %s",
            (token_hash.lower(),),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def revoke_refresh_token(
    token_id: int,
    replaced_by_token_id: int | None = None,
    dsn: str | None = None,
) -> bool:
    """Marks a refresh token as revoked, optionally linking to its replacement token."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.refresh_tokens
            SET revoked_at = CURRENT_TIMESTAMP, replaced_by_token_id = %s
            WHERE id = %s
            """,
            (replaced_by_token_id, token_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Audit Logs (JSONB details + INET ip_address)
# ----------------------------------------------------------------------
