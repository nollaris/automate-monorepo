"""Shared constants, normalization, and row hydration helpers for urgent requests."""

from __future__ import annotations

import logging
import re
from datetime import UTC, datetime
from typing import Any

import psycopg

from ..common import _clean_emp_id

logger = logging.getLogger(__name__)

VALID_URGENT_STATUSES = ("pending", "in_progress", "completed", "cancelled")
VALID_ACCOUNT_CODES = ("AD", "EMAIL", "EXT_WEB_APP", "INTERNET", "VPN")


def normalize_employee_id(raw: str | None) -> str | None:
    cleaned = _clean_emp_id(raw)
    if not cleaned:
        return None
    norm = re.sub(r"[^A-Za-z0-9]", "", cleaned).upper()
    return norm or None


def _to_iso(value: Any) -> str | None:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _parse_dt(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    dt = datetime.fromisoformat(str(value))
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _generate_urgent_code(cursor: psycopg.Cursor[Any]) -> str:
    now = datetime.now(UTC)
    prefix = f"URG-{now.strftime('%Y%m')}-"
    cursor.execute(
        """
        SELECT COALESCE(
            MAX(CAST(NULLIF(substring(urgent_code FROM '[0-9]+$'), '') AS INTEGER)),
            0
        ) AS max_seq
        FROM public.urgent_requests
        WHERE urgent_code LIKE %s
        """,
        (f"{prefix}%",),
    )
    row = cursor.fetchone()
    next_seq = int(row["max_seq"] if row and row.get("max_seq") is not None else 0) + 1
    return f"{prefix}{next_seq:04d}"


def _hydrate_urgent_rows(
    cursor: psycopg.Cursor[Any], rows: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    if not rows:
        return []

    ids = [int(r["id"]) for r in rows]

    # Hospitals
    cursor.execute(
        """
        SELECT urh.urgent_request_id, h.id, h.code, h.name_th
        FROM public.urgent_request_hospitals urh
        JOIN public.hospitals h ON h.id = urh.hospital_id
        WHERE urh.urgent_request_id = ANY(%s)
        ORDER BY h.code ASC
        """,
        (ids,),
    )
    hosp_map: dict[int, list[dict[str, Any]]] = {i: [] for i in ids}
    for hr in cursor.fetchall():
        hosp_map[int(hr["urgent_request_id"])].append(
            {"id": int(hr["id"]), "code": hr["code"], "name_th": hr["name_th"]}
        )

    # Accounts
    cursor.execute(
        """
        SELECT ura.urgent_request_id, at.code, at.name_th, ura.provisioned_username
        FROM public.urgent_request_accounts ura
        JOIN public.account_types at ON at.id = ura.account_type_id
        WHERE ura.urgent_request_id = ANY(%s)
        ORDER BY at.sort_order ASC, at.code ASC
        """,
        (ids,),
    )
    acct_map: dict[int, list[dict[str, Any]]] = {i: [] for i in ids}
    for ar in cursor.fetchall():
        acct_map[int(ar["urgent_request_id"])].append(
            {
                "code": ar["code"],
                "name_th": ar["name_th"],
                "provisioned_username": ar.get("provisioned_username"),
            }
        )

    # Assignees
    cursor.execute(
        """
        SELECT ua.urgent_request_id, u.id, u.username, COALESCE(u.full_name, u.username) AS full_name,
               ua.assignment_source
        FROM public.urgent_request_assignees ua
        JOIN public.system_users u ON u.id = ua.user_id
        WHERE ua.urgent_request_id = ANY(%s)
        ORDER BY u.username ASC
        """,
        (ids,),
    )
    assignee_map: dict[int, list[dict[str, Any]]] = {i: [] for i in ids}
    for asr in cursor.fetchall():
        assignee_map[int(asr["urgent_request_id"])].append(
            {
                "id": int(asr["id"]),
                "username": asr["username"],
                "full_name": asr["full_name"],
                "assignment_source": asr["assignment_source"],
            }
        )

    # Matched request info
    matched_ids = [
        int(r["matched_request_id"]) for r in rows if r.get("matched_request_id")
    ]
    matched_map: dict[int, dict[str, Any]] = {}
    if matched_ids:
        cursor.execute(
            """
            SELECT id, ref_no, name_th, name_en, employee_id, req_type, status
            FROM public.user_requests
            WHERE id = ANY(%s)
            """,
            (matched_ids,),
        )
        for mr in cursor.fetchall():
            matched_map[int(mr["id"])] = {
                "id": int(mr["id"]),
                "ref_no": mr["ref_no"],
                "name_th": mr.get("name_th"),
                "name_en": mr.get("name_en"),
                "employee_id": mr.get("employee_id"),
                "req_type": mr.get("req_type"),
                "status": mr.get("status"),
            }

    result: list[dict[str, Any]] = []
    for r in rows:
        uid = int(r["id"])
        pw_has = bool(r.get("has_password"))
        result.append(
            {
                "id": uid,
                "urgent_code": r["urgent_code"],
                "request_id": r.get("request_id"),
                "req_type": r["req_type"],
                "name_th": r.get("name_th"),
                "name_en": r.get("name_en"),
                "employee_id": r.get("employee_id"),
                "position": r.get("position"),
                "department_affil": r.get("department_affil"),
                "division": r.get("division"),
                "department": r.get("department"),
                "provisioned_username": r.get("provisioned_username"),
                "provisioned_email": r.get("provisioned_email"),
                "additional_info": r.get("additional_info"),
                "status": r["status"],
                "match_status": r["match_status"],
                "matched_request_id": int(r["matched_request_id"])
                if r.get("matched_request_id") is not None
                else None,
                "matched_request": matched_map.get(int(r["matched_request_id"]))
                if r.get("matched_request_id") is not None
                else None,
                "matched_at": _to_iso(r.get("matched_at")),
                "has_pdf": bool(r.get("pdf_storage_key")),
                "pdf_original_name": r.get("pdf_original_name"),
                "pdf_size_bytes": int(r["pdf_size_bytes"])
                if r.get("pdf_size_bytes") is not None
                else None,
                "pdf_uploaded_at": _to_iso(r.get("pdf_uploaded_at")),
                "has_password": pw_has,
                "password_set_at": _to_iso(r.get("password_set_at")),
                "password_expires_at": _to_iso(r.get("password_expires_at")),
                "password_purged_at": _to_iso(r.get("password_purged_at")),
                "hospitals": hosp_map.get(uid, []),
                "accounts": acct_map.get(uid, []),
                "assignees": assignee_map.get(uid, []),
                "created_by": r.get("created_by"),
                "completed_by": r.get("completed_by"),
                "completed_at": _to_iso(r.get("completed_at")),
                "created_at": _to_iso(r.get("created_at")),
                "updated_at": _to_iso(r.get("updated_at")),
            }
        )
    return result


def _base_select_columns() -> str:
    return """
        ur.id, ur.urgent_code, ur.request_id, ur.req_type, ur.name_th, ur.name_en,
        ur.employee_id, ur.position, ur.department_affil, ur.division, ur.department,
        ur.provisioned_username, ur.provisioned_email, ur.additional_info, ur.status, ur.match_status,
        ur.matched_request_id, ur.matched_at, ur.matched_by,
        ur.pdf_storage_key, ur.pdf_original_name, ur.pdf_size_bytes, ur.pdf_uploaded_at,
        (ur.password_ciphertext IS NOT NULL) AS has_password,
        ur.password_set_at, ur.password_expires_at, ur.password_purged_at,
        ur.created_by, ur.completed_by, ur.completed_at, ur.created_at, ur.updated_at
    """


def _sync_hospitals_in_tx(
    cursor: psycopg.Cursor[Any], urgent_id: int, hospital_ids: list[int]
) -> None:
    cursor.execute(
        "DELETE FROM public.urgent_request_hospitals WHERE urgent_request_id = %s",
        (urgent_id,),
    )
    unique_hids = list(dict.fromkeys(int(x) for x in hospital_ids if x is not None))
    if unique_hids:
        cursor.executemany(
            """
            INSERT INTO public.urgent_request_hospitals (urgent_request_id, hospital_id)
            VALUES (%s, %s)
            ON CONFLICT (urgent_request_id, hospital_id) DO NOTHING
            """,
            [(urgent_id, hid) for hid in unique_hids],
        )


def _sync_accounts_in_tx(
    cursor: psycopg.Cursor[Any], urgent_id: int, account_codes: list[str]
) -> None:
    cursor.execute(
        "DELETE FROM public.urgent_request_accounts WHERE urgent_request_id = %s",
        (urgent_id,),
    )
    normalized = [c.strip().upper() for c in account_codes if c and c.strip()]
    if not normalized:
        return
    cursor.execute(
        "SELECT id, code FROM public.account_types WHERE code = ANY(%s)",
        (normalized,),
    )
    rows = cursor.fetchall()
    if rows:
        cursor.executemany(
            """
            INSERT INTO public.urgent_request_accounts (urgent_request_id, account_type_id)
            VALUES (%s, %s)
            ON CONFLICT (urgent_request_id, account_type_id) DO NOTHING
            """,
            [(urgent_id, int(row["id"])) for row in rows],
        )


def _sync_assignees_in_tx(
    cursor: psycopg.Cursor[Any],
    urgent_id: int,
    assignee_ids: list[int],
    source: str = "manual",
) -> None:
    cursor.execute(
        "DELETE FROM public.urgent_request_assignees WHERE urgent_request_id = %s",
        (urgent_id,),
    )
    unique_uids = list(dict.fromkeys(int(x) for x in assignee_ids if x is not None))
    if unique_uids:
        cursor.executemany(
            """
            INSERT INTO public.urgent_request_assignees (urgent_request_id, user_id, assignment_source)
            VALUES (%s, %s, %s)
            ON CONFLICT (urgent_request_id, user_id) DO NOTHING
            """,
            [(urgent_id, uid, source) for uid in unique_uids],
        )
