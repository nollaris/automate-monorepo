"""Database operations for auto-sync schedule and encrypted portal credentials."""

from typing import Any

from .connection import ensure_db_initialized, get_db_connection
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


def get_auto_sync_settings(dsn: str | None = None) -> dict[str, Any]:
    """Returns public auto-sync configuration without exposing the stored password."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT enabled, scope, interval_minutes, portal_username,
                   portal_password_enc, last_run_at, updated_at
            FROM public.auto_sync_settings
            WHERE id = 1
            """
        )
        row = cursor.fetchone()
        if not row:
            return dict(_DEFAULT_AUTO_SYNC_SETTINGS)
        return {
            "enabled": bool(row["enabled"]),
            "scope": row["scope"] or "all",
            "interval_minutes": int(row["interval_minutes"] or 60),
            "portal_username": row["portal_username"] or "",
            "has_password": bool(row.get("portal_password_enc")),
            "last_run_at": row.get("last_run_at"),
            "updated_at": row.get("updated_at"),
        }
    finally:
        conn.close()


def get_auto_sync_credentials(dsn: str | None = None) -> dict[str, Any] | None:
    """Internal helper returning decrypted portal credentials for the scheduler."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT enabled, scope, interval_minutes, portal_username,
                   portal_password_enc, last_run_at
            FROM public.auto_sync_settings
            WHERE id = 1
            """
        )
        row = cursor.fetchone()
        if not row:
            return None
        password = decrypt_portal_password(row.get("portal_password_enc"))
        return {
            "enabled": bool(row["enabled"]),
            "scope": row["scope"] or "all",
            "interval_minutes": int(row["interval_minutes"] or 60),
            "portal_username": (row["portal_username"] or "").strip(),
            "portal_password": password or "",
            "last_run_at": row.get("last_run_at"),
        }
    finally:
        conn.close()


def upsert_auto_sync_settings(
    *,
    enabled: bool,
    scope: str,
    interval_minutes: int,
    portal_username: str,
    portal_password: str | None,
    clear_credentials: bool = False,
    updated_by: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Saves auto-sync configuration, preserving existing password when omitted."""
    ensure_db_initialized(dsn)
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

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO public.auto_sync_settings (
                id, enabled, scope, interval_minutes,
                portal_username, portal_password_enc, updated_by
            )
            VALUES (1, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                enabled = EXCLUDED.enabled,
                scope = EXCLUDED.scope,
                interval_minutes = EXCLUDED.interval_minutes,
                portal_username = EXCLUDED.portal_username,
                portal_password_enc = CASE
                    WHEN %s THEN NULL
                    ELSE COALESCE(
                        EXCLUDED.portal_password_enc,
                        public.auto_sync_settings.portal_password_enc
                    )
                END,
                updated_by = EXCLUDED.updated_by
            RETURNING enabled, scope, interval_minutes, portal_username,
                      portal_password_enc, last_run_at, updated_at
            """,
            (
                effective_enabled,
                scope,
                interval_minutes,
                clean_username,
                encrypted_pw,
                updated_by,
                clear_credentials,
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return {
            "enabled": bool(row["enabled"]),
            "scope": row["scope"] or "all",
            "interval_minutes": int(row["interval_minutes"] or 60),
            "portal_username": row["portal_username"] or "",
            "has_password": bool(row.get("portal_password_enc")),
            "last_run_at": row.get("last_run_at"),
            "updated_at": row.get("updated_at"),
        }
    finally:
        conn.close()


def mark_auto_sync_last_run(dsn: str | None = None) -> None:
    """Updates last_run_at timestamp for the singleton auto-sync configuration."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE public.auto_sync_settings SET last_run_at = CURRENT_TIMESTAMP WHERE id = 1"
        )
        conn.commit()
    finally:
        conn.close()
