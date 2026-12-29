"""User CRUD, hospital mappings, and password operations."""

import logging
import secrets
from typing import Any

import psycopg
from werkzeug.security import generate_password_hash

from .. import config
from ..core.config import get_settings
from ..core.exceptions import ValidationError
from .common import (
    _clean_text,
)
from .connection import ensure_db_initialized, get_db_connection


def seed_initial_admin(
    admin_username: str | None = None,
    admin_password: str | None = None,
    dsn: str | None = None,
) -> None:
    """Seeds default Admin from .env if system_users table has no admin."""
    config.load_env()
    uname = (admin_username or config.ADMIN_USERNAME).strip().lower()
    pword = (
        admin_password
        if admin_password is not None
        else (get_settings().ADMIN_PASSWORD or config.ADMIN_PASSWORD)
    )

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.system_users WHERE username = %s", (uname,)
        )
        existing = cursor.fetchone()

        if not existing:
            cursor.execute("SELECT id FROM public.system_users WHERE role = 'admin'")
            any_admin = cursor.fetchone()
            if not any_admin:
                generated_password = False
                effective_password = pword.strip() if pword else ""
                if not effective_password:
                    effective_password = secrets.token_urlsafe(12)
                    generated_password = True
                pwd_hash = generate_password_hash(effective_password)
                cursor.execute(
                    """
                    INSERT INTO public.system_users (
                        username, password_hash, full_name, role,
                        must_change_password, is_active
                    )
                    VALUES (%s, %s, %s, 'admin', TRUE, TRUE)
                    """,
                    (uname, pwd_hash, "Administrator (Default)"),
                )
                conn.commit()
                if generated_password:
                    banner = (
                        "\n====================================================================\n"
                        "[AccessOps] Initial administrator account created\n"
                        f"  Username : {uname}\n"
                        f"  Password : {effective_password}\n"
                        "Please log in and change this temporary password immediately.\n"
                        "===================================================================="
                    )
                    logging.getLogger("uvicorn.error").warning(banner)
                    print(banner, flush=True)
    finally:
        conn.close()


def _sync_user_request_assignments_in_tx(
    cursor: psycopg.Cursor[Any], user_id: int
) -> None:
    """
    Synchronizes 'auto' request_assignees for a user based on their current
    user_hospitals and active status. Preserves any 'manual' assignments.
    """
    cursor.execute(
        """
        DELETE FROM public.request_assignees ra
        WHERE ra.user_id = %s
          AND ra.assignment_source = 'auto'
          AND NOT EXISTS (
              SELECT 1
              FROM public.request_hospitals rh
              INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
              INNER JOIN public.system_users su ON su.id = uh.user_id
              WHERE rh.request_id = ra.request_id
                AND uh.user_id = %s
                AND su.is_active = TRUE
          )
        """,
        (user_id, user_id),
    )
    cursor.execute(
        """
        INSERT INTO public.request_assignees (request_id, user_id, assignment_source)
        SELECT DISTINCT rh.request_id, %s, 'auto'
        FROM public.request_hospitals rh
        INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
        INNER JOIN public.system_users su ON su.id = uh.user_id
        WHERE uh.user_id = %s
          AND su.is_active = TRUE
        ON CONFLICT (request_id, user_id) DO NOTHING
        """,
        (user_id, user_id),
    )


def _sync_user_hospitals_in_tx(
    cursor: psycopg.Cursor[Any], user_id: int, hospital_codes: list[str] | None
) -> None:
    """Replaces user_hospitals rows for a user based on hospital codes (e.g. ['PT1', 'PT2'])."""
    if hospital_codes is None:
        return
    clean_codes = list(
        dict.fromkeys(c.strip().upper() for c in hospital_codes if c and c.strip())
    )
    cursor.execute("DELETE FROM public.user_hospitals WHERE user_id = %s", (user_id,))
    if not clean_codes:
        return
    cursor.execute(
        """
        SELECT id, code
        FROM public.hospitals
        WHERE UPPER(code) = ANY(%s)
        """,
        (clean_codes,),
    )
    hospital_rows = cursor.fetchall()
    if hospital_rows:
        cursor.executemany(
            """
            INSERT INTO public.user_hospitals (user_id, hospital_id)
            VALUES (%s, %s)
            ON CONFLICT (user_id, hospital_id) DO NOTHING
            """,
            [(user_id, h_row["id"]) for h_row in hospital_rows],
        )


def _fetch_user_hospitals_map(
    cursor: psycopg.Cursor[Any], user_ids: list[int]
) -> dict[int, list[dict[str, str]]]:
    """Batch-fetches hospital responsibilities for a list of user IDs."""
    if not user_ids:
        return {}
    cursor.execute(
        """
        SELECT uh.user_id, h.code, h.name_th, h.hospital_group
        FROM public.user_hospitals uh
        INNER JOIN public.hospitals h ON h.id = uh.hospital_id
        WHERE uh.user_id = ANY(%s)
        ORDER BY h.code ASC
        """,
        (user_ids,),
    )
    result: dict[int, list[dict[str, str]]] = {}
    for row in cursor.fetchall():
        result.setdefault(row["user_id"], []).append(
            {
                "code": row["code"],
                "name_th": row["name_th"],
                "hospital_group": row["hospital_group"],
            }
        )
    return result


def create_user(
    username: str,
    password: str,
    full_name: str,
    role: str,
    must_change_password: int | bool = True,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
) -> int:
    """Creates a new system user with hashed password."""
    ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    role = (role or "operator").strip().lower()

    if not uname:
        raise ValidationError("Username must not be empty")
    if role not in ("admin", "operator", "audit"):
        raise ValidationError("Role must be admin, operator, or audit")
    if len(password) < 8:
        raise ValidationError("Password must be at least 8 characters long")

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.system_users WHERE username = %s", (uname,)
        )
        if cursor.fetchone():
            raise ValidationError(f"Username '{uname}' already exists")

        pwd_hash = generate_password_hash(password)
        cursor.execute(
            """
            INSERT INTO public.system_users (
                username, password_hash, full_name, role,
                must_change_password, is_active
            )
            VALUES (%s, %s, %s, %s, %s, TRUE)
            RETURNING id
            """,
            (
                uname,
                pwd_hash,
                _clean_text(full_name),
                role,
                bool(must_change_password),
            ),
        )
        row = cursor.fetchone()
        user_id = row["id"] if row else 0
        if user_id and hospital_codes is not None:
            _sync_user_hospitals_in_tx(cursor, user_id, hospital_codes)
        conn.commit()
        return user_id
    finally:
        conn.close()


def get_user_by_id(user_id: int, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches user details by user ID."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            WHERE id = %s
            """,
            (user_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        user_dict = dict(row)
        hosp_map = _fetch_user_hospitals_map(cursor, [user_id])
        hospitals = hosp_map.get(user_id, [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict
    finally:
        conn.close()


def get_user_by_username(
    username: str, dsn: str | None = None
) -> dict[str, Any] | None:
    """Fetches user details by username."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            WHERE username = %s
            """,
            (username.strip().lower(),),
        )
        row = cursor.fetchone()
        if not row:
            return None
        user_dict = dict(row)
        hosp_map = _fetch_user_hospitals_map(cursor, [user_dict["id"]])
        hospitals = hosp_map.get(user_dict["id"], [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict
    finally:
        conn.close()


def get_all_users(dsn: str | None = None) -> list[dict[str, Any]]:
    """Returns list of all registered users."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            ORDER BY id ASC
            """
        )
        users = [dict(r) for r in cursor.fetchall()]
        hosp_map = _fetch_user_hospitals_map(cursor, [u["id"] for u in users])
        for u in users:
            hospitals = hosp_map.get(u["id"], [])
            u["hospitals"] = hospitals
            u["hospital_codes"] = [h["code"] for h in hospitals]
        return users
    finally:
        conn.close()


def update_user_password(
    user_id: int,
    new_password: str,
    clear_must_change: bool = True,
    dsn: str | None = None,
) -> bool:
    """Updates password for a user and optionally clears must_change_password flag."""
    ensure_db_initialized(dsn)
    if len(new_password) < 8:
        raise ValidationError("New password must be at least 8 characters long")

    pwd_hash = generate_password_hash(new_password)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.system_users
            SET password_hash = %s, must_change_password = %s
            WHERE id = %s
            """,
            (pwd_hash, not clear_must_change, user_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def update_user(
    user_id: int,
    full_name: str,
    role: str,
    is_active: int | bool,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
) -> bool:
    """Updates user full name, role, active status, and optional hospital responsibilities."""
    ensure_db_initialized(dsn)
    role = (role or "operator").strip().lower()
    if role not in ("admin", "operator", "audit"):
        raise ValidationError("Role must be admin, operator, or audit")

    active_bool = bool(is_active)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if role != "admin" or not active_bool:
            cursor.execute(
                "SELECT id FROM public.system_users WHERE role = 'admin' AND is_active = TRUE AND id != %s",
                (user_id,),
            )
            other_admins = cursor.fetchall()
            cursor.execute(
                "SELECT role FROM public.system_users WHERE id = %s", (user_id,)
            )
            cur = cursor.fetchone()
            if cur and cur["role"] == "admin" and len(other_admins) == 0:
                raise ValidationError(
                    "Cannot demote or deactivate the last Administrator"
                )

        cursor.execute(
            """
            UPDATE public.system_users
            SET full_name = %s, role = %s, is_active = %s
            WHERE id = %s
            """,
            (_clean_text(full_name), role, active_bool, user_id),
        )
        affected = cursor.rowcount
        if affected > 0:
            if hospital_codes is not None:
                _sync_user_hospitals_in_tx(cursor, user_id, hospital_codes)
            _sync_user_request_assignments_in_tx(cursor, user_id)
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def reset_user_password(
    user_id: int,
    temp_password: str,
    must_change_password: int | bool = True,
    dsn: str | None = None,
) -> bool:
    """Resets user password and sets must_change_password flag."""
    ensure_db_initialized(dsn)
    if len(temp_password) < 8:
        raise ValidationError("Temporary password must be at least 8 characters long")

    pwd_hash = generate_password_hash(temp_password)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.system_users
            SET password_hash = %s, must_change_password = %s
            WHERE id = %s
            """,
            (pwd_hash, bool(must_change_password), user_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def delete_user(user_id: int, dsn: str | None = None) -> bool:
    """Deletes a user account, preventing deletion of the last admin."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT role FROM public.system_users WHERE id = %s", (user_id,))
        target = cursor.fetchone()
        if not target:
            return False

        if target["role"] == "admin":
            cursor.execute(
                "SELECT id FROM public.system_users WHERE role = 'admin' AND is_active = TRUE AND id != %s",
                (user_id,),
            )
            if len(cursor.fetchall()) == 0:
                raise ValidationError("Cannot delete the last Administrator account")

        cursor.execute("DELETE FROM public.system_users WHERE id = %s", (user_id,))
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


# ==============================================================================
# User Sessions & Refresh Tokens Management
# ==============================================================================
