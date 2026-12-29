"""Encrypted password storage and purge operations for urgent requests."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from ..connection import ensure_db_initialized, get_db_connection

logger = logging.getLogger(__name__)


def set_urgent_password_ciphertext(
    urgent_id: int,
    *,
    ciphertext: bytes,
    key_version: str,
    expires_at: datetime,
    dsn: str | None = None,
) -> bool:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET password_ciphertext = %s,
                password_key_version = %s,
                password_set_at = CURRENT_TIMESTAMP,
                password_expires_at = %s,
                password_purged_at = NULL
            WHERE id = %s
            """,
            (ciphertext, key_version, expires_at, urgent_id),
        )
        updated = cursor.rowcount > 0
        conn.commit()
        return updated
    finally:
        conn.close()


def get_urgent_password_ciphertext(
    urgent_id: int, *, dsn: str | None = None
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, password_ciphertext, password_key_version, password_expires_at, password_purged_at
            FROM public.urgent_requests
            WHERE id = %s
            """,
            (urgent_id,),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def purge_urgent_password(urgent_id: int, *, dsn: str | None = None) -> bool:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET password_ciphertext = NULL,
                password_key_version = NULL,
                password_purged_at = CURRENT_TIMESTAMP
            WHERE id = %s
              AND password_ciphertext IS NOT NULL
            """,
            (urgent_id,),
        )
        purged = cursor.rowcount > 0
        conn.commit()
        return purged
    finally:
        conn.close()


def purge_expired_urgent_passwords(*, dsn: str | None = None) -> int:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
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
        count = cursor.rowcount
        conn.commit()
        return count
    finally:
        conn.close()
