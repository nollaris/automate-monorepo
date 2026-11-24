"""Audit log persistence."""

import json
from typing import Any

from .common import (
    _clean_text,
    _safe_inet,
)
from .connection import get_db_connection


def record_audit_log(
    action: str,
    user_id: int | None = None,
    username: str = "",
    role: str = "",
    target_type: str = "",
    target_id: str = "",
    details: str | dict[str, Any] = "",
    ip_address: str = "",
    status: str = "success",
    dsn: str | None = None,
) -> int:
    """Records an audit log entry in PostgreSQL using JSONB details and INET ip_address."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()

        details_json: str | None = None
        if isinstance(details, (dict, list)):
            details_json = json.dumps(details, ensure_ascii=False)
        elif details is not None:
            text_val = _clean_text(details)
            if text_val is not None:
                try:
                    parsed = json.loads(text_val)
                    details_json = json.dumps(parsed, ensure_ascii=False)
                except Exception:
                    details_json = json.dumps({"message": text_val}, ensure_ascii=False)

        safe_uid = user_id
        if safe_uid is not None:
            cursor.execute(
                "SELECT 1 FROM public.system_users WHERE id = %s", (safe_uid,)
            )
            if not cursor.fetchone():
                safe_uid = None

        cursor.execute(
            """
            INSERT INTO public.audit_logs (
                "timestamp", user_id, username, role, action,
                target_type, target_id, details, ip_address, status
            )
            VALUES (
                CURRENT_TIMESTAMP, %s, %s, %s, %s,
                %s, %s, %s::jsonb, %s::inet, %s
            )
            RETURNING id
            """,
            (
                safe_uid,
                _clean_text(username),
                _clean_text(role),
                action.strip(),
                _clean_text(target_type),
                _clean_text(target_id),
                details_json,
                _safe_inet(ip_address),
                "failed" if status == "failed" else "success",
            ),
        )
        row = cursor.fetchone()
        new_id = row["id"] if row else 0
        conn.commit()
        return new_id
    finally:
        conn.close()


def get_audit_logs(
    page: int = 1,
    limit: int = 50,
    action: str | None = None,
    username: str | None = None,
    search: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    dsn: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Returns paginated audit logs with JSONB details serialized cleanly for API consumers."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        conditions: list[str] = []
        params: list[Any] = []

        if action:
            conditions.append("action = %s")
            params.append(action)

        if username:
            conditions.append("username = %s")
            params.append(username)

        if start_date:
            conditions.append(
                "\"timestamp\" >= (%s || ' 00:00:00')::timestamp AT TIME ZONE 'Asia/Bangkok'"
            )
            params.append(start_date)

        if end_date:
            conditions.append(
                "\"timestamp\" <= (%s || ' 23:59:59')::timestamp AT TIME ZONE 'Asia/Bangkok'"
            )
            params.append(end_date)

        if search:
            search_term = f"%{search.strip()}%"
            conditions.append(
                "(action ILIKE %s OR COALESCE(username, '') ILIKE %s "
                "OR COALESCE(target_type, '') ILIKE %s OR COALESCE(target_id, '') ILIKE %s "
                "OR COALESCE(details::text, '') ILIKE %s)"
            )
            params.extend([search_term] * 5)

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

        cursor.execute(
            f"SELECT COUNT(*) AS total FROM public.audit_logs {where_clause}", params
        )
        total_row = cursor.fetchone()
        total = total_row["total"] if total_row else 0

        offset = max(0, (page - 1) * limit)
        cursor.execute(
            f"""
            SELECT id,
                   "timestamp" AS timestamp,
                   user_id,
                   COALESCE(username, '') AS username,
                   COALESCE(role, '') AS role,
                   action,
                   COALESCE(target_type, '') AS target_type,
                   COALESCE(target_id, '') AS target_id,
                   COALESCE(details::text, '') AS details,
                   COALESCE(host(ip_address), '') AS ip_address,
                   status
            FROM public.audit_logs
            {where_clause}
            ORDER BY id DESC
            LIMIT %s OFFSET %s
            """,
            params + [limit, offset],
        )
        return [dict(row) for row in cursor.fetchall()], total
    finally:
        conn.close()


def get_audit_log_by_id(
    log_id: int,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Returns a single audit log event by ID, or None if not found."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id,
                   "timestamp" AS timestamp,
                   user_id,
                   COALESCE(username, '') AS username,
                   COALESCE(role, '') AS role,
                   action,
                   COALESCE(target_type, '') AS target_type,
                   COALESCE(target_id, '') AS target_id,
                   COALESCE(details::text, '') AS details,
                   COALESCE(host(ip_address), '') AS ip_address,
                   status
            FROM public.audit_logs
            WHERE id = %s
            """,
            (log_id,),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def clear_audit_logs(
    older_than_days: int | None = None,
    dsn: str | None = None,
) -> int:
    """Clears audit logs, optionally older than a given number of days."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if older_than_days is not None and older_than_days > 0:
            cursor.execute(
                """
                DELETE FROM public.audit_logs
                WHERE "timestamp" < NOW() - (%s * INTERVAL '1 day')
                """,
                (older_than_days,),
            )
        else:
            cursor.execute("DELETE FROM public.audit_logs")
        deleted = cursor.rowcount
        conn.commit()
        return deleted
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Sync History (UUID id + triggered_by_user_id FK)
# ----------------------------------------------------------------------
