"""Database operations for urgent requests, PDF metadata, encrypted passwords, and match links."""

from __future__ import annotations

import logging
import re
from datetime import UTC, datetime, timedelta
from typing import Any

import psycopg

from ..core.config import get_settings
from ..form_parser import normalize_thai_text
from .common import _clean_emp_id, _clean_text, _normalize_req_type
from .connection import ensure_db_initialized, get_db_connection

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


def _try_match_by_ref_no_in_tx(
    cursor: psycopg.Cursor[Any],
    urgent_id: int,
    request_id_text: str | None,
) -> bool:
    """Attempts to auto-link an urgent request to a portal user_request by exact ref_no."""
    ref = _clean_text(request_id_text)
    if not ref:
        return False

    cursor.execute(
        """
        SELECT r.id
        FROM public.user_requests r
        WHERE upper(btrim(r.ref_no)) = upper(btrim(%s))
          AND NOT EXISTS (
              SELECT 1
              FROM public.urgent_match_links ml_conf
              WHERE ml_conf.request_id = r.id
                AND ml_conf.link_status = 'confirmed'
                AND ml_conf.urgent_request_id <> %s
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.urgent_match_links ml_block
              WHERE ml_block.urgent_request_id = %s
                AND ml_block.request_id = r.id
                AND ml_block.link_status IN ('rejected', 'unlinked')
          )
        ORDER BY r.id DESC
        LIMIT 2
        """,
        (ref, urgent_id, urgent_id),
    )
    matches = cursor.fetchall()
    if len(matches) != 1:
        return False

    req_id = int(matches[0]["id"])
    cursor.execute(
        """
        INSERT INTO public.urgent_match_links (
            urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
        )
        VALUES (%s, %s, 'confirmed', 'ref_no', 100, CURRENT_TIMESTAMP)
        ON CONFLICT (urgent_request_id, request_id)
        DO UPDATE SET link_status = 'confirmed',
                      match_reason = EXCLUDED.match_reason,
                      match_score = EXCLUDED.match_score,
                      decided_at = CURRENT_TIMESTAMP
        WHERE public.urgent_match_links.link_status IN ('suggested', 'confirmed')
        """,
        (urgent_id, req_id),
    )
    if cursor.rowcount == 0:
        return False

    cursor.execute(
        """
        UPDATE public.urgent_match_links
        SET link_status = 'rejected', decided_at = CURRENT_TIMESTAMP
        WHERE urgent_request_id = %s
          AND request_id <> %s
          AND link_status = 'suggested'
        """,
        (urgent_id, req_id),
    )
    cursor.execute(
        """
        UPDATE public.urgent_requests
        SET match_status = 'matched',
            matched_request_id = %s,
            matched_at = CURRENT_TIMESTAMP,
            matched_by = NULL
        WHERE id = %s
        """,
        (req_id, urgent_id),
    )
    return True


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
    for hid in dict.fromkeys(int(x) for x in hospital_ids if x is not None):
        cursor.execute(
            """
            INSERT INTO public.urgent_request_hospitals (urgent_request_id, hospital_id)
            VALUES (%s, %s)
            ON CONFLICT (urgent_request_id, hospital_id) DO NOTHING
            """,
            (urgent_id, hid),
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
    for row in cursor.fetchall():
        cursor.execute(
            """
            INSERT INTO public.urgent_request_accounts (urgent_request_id, account_type_id)
            VALUES (%s, %s)
            ON CONFLICT (urgent_request_id, account_type_id) DO NOTHING
            """,
            (urgent_id, int(row["id"])),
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
    for uid in dict.fromkeys(int(x) for x in assignee_ids if x is not None):
        cursor.execute(
            """
            INSERT INTO public.urgent_request_assignees (urgent_request_id, user_id, assignment_source)
            VALUES (%s, %s, %s)
            ON CONFLICT (urgent_request_id, user_id) DO NOTHING
            """,
            (urgent_id, uid, source),
        )


def create_urgent_request(
    *,
    payload: dict[str, Any],
    created_by: int | None,
    pdf_meta: dict[str, Any] | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        urgent_code = _generate_urgent_code(cursor)
        request_id_val = _clean_text(payload.get("request_id"))
        req_type = _normalize_req_type(payload.get("req_type"))
        name_th = _clean_text(normalize_thai_text(payload.get("name_th") or ""))
        name_en = _clean_text(payload.get("name_en"))
        emp_id = _clean_emp_id(payload.get("employee_id"))
        emp_id_norm = normalize_employee_id(emp_id)
        position = _clean_text(normalize_thai_text(payload.get("position") or ""))
        affil = _clean_text(normalize_thai_text(payload.get("department_affil") or ""))
        division = _clean_text(normalize_thai_text(payload.get("division") or ""))
        department = _clean_text(normalize_thai_text(payload.get("department") or ""))
        provisioned_username = _clean_text(payload.get("provisioned_username"))
        provisioned_email = _clean_text(payload.get("provisioned_email"))
        additional_info = _clean_text(
            normalize_thai_text(payload.get("additional_info") or "")
        )

        pdf_storage_key = pdf_meta.get("storage_key") if pdf_meta else None
        pdf_original_name = pdf_meta.get("original_name") if pdf_meta else None
        pdf_size_bytes = pdf_meta.get("size_bytes") if pdf_meta else None
        pdf_sha256 = pdf_meta.get("sha256") if pdf_meta else None
        pdf_uploaded_at = datetime.now(UTC) if pdf_meta else None

        cursor.execute(
            """
            INSERT INTO public.urgent_requests (
                urgent_code, request_id, req_type, name_th, name_en, employee_id, employee_id_norm,
                position, department_affil, division, department,
                provisioned_username, provisioned_email, additional_info, status, match_status,
                pdf_storage_key, pdf_original_name, pdf_size_bytes, pdf_sha256, pdf_uploaded_at,
                created_by
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s,
                %s, %s, %s, 'pending', 'unmatched',
                %s, %s, %s, %s, %s,
                %s
            )
            RETURNING id
            """,
            (
                urgent_code,
                request_id_val,
                req_type,
                name_th,
                name_en,
                emp_id,
                emp_id_norm,
                position,
                affil,
                division,
                department,
                provisioned_username,
                provisioned_email,
                additional_info,
                pdf_storage_key,
                pdf_original_name,
                pdf_size_bytes,
                pdf_sha256,
                pdf_uploaded_at,
                created_by,
            ),
        )
        urgent_id = int(cursor.fetchone()["id"])

        hospital_ids = payload.get("hospital_ids") or []
        _sync_hospitals_in_tx(cursor, urgent_id, hospital_ids)
        _sync_accounts_in_tx(cursor, urgent_id, payload.get("account_codes") or [])

        assignee_ids = payload.get("assignee_ids")
        if assignee_ids is not None:
            _sync_assignees_in_tx(cursor, urgent_id, assignee_ids, source="manual")
        elif hospital_ids:
            cursor.execute(
                """
                SELECT DISTINCT uh.user_id
                FROM public.user_hospitals uh
                JOIN public.system_users u ON u.id = uh.user_id
                WHERE uh.hospital_id = ANY(%s)
                  AND u.role = 'operator'
                  AND u.is_active = TRUE
                """,
                (list(dict.fromkeys(int(h) for h in hospital_ids)),),
            )
            auto_ids = [int(r["user_id"]) for r in cursor.fetchall()]
            if auto_ids:
                _sync_assignees_in_tx(cursor, urgent_id, auto_ids, source="auto")

        if request_id_val:
            _try_match_by_ref_no_in_tx(cursor, urgent_id, request_id_val)

        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        hydrated = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        hydrated["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return hydrated
    finally:
        conn.close()


def get_urgent_request_by_id(
    urgent_id: int, *, dsn: str | None = None
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        item = _hydrate_urgent_rows(cursor, [dict(row)])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        return item
    finally:
        conn.close()


def _get_match_candidates_in_tx(
    cursor: psycopg.Cursor[Any], urgent_id: int
) -> list[dict[str, Any]]:
    cursor.execute(
        """
        SELECT ml.id, ml.request_id, ml.link_status, ml.match_reason, ml.match_score,
               ml.decided_by, ml.decided_at, ml.created_at,
               r.ref_no, r.name_th, r.name_en, r.employee_id, r.req_type, r.status AS request_status,
               COALESCE(
                   (
                       SELECT string_agg(h.code, ', ' ORDER BY h.code)
                       FROM public.request_hospitals rh
                       JOIN public.hospitals h ON h.id = rh.hospital_id
                       WHERE rh.request_id = r.id
                   ),
                   ''
               ) AS hospital_codes
        FROM public.urgent_match_links ml
        JOIN public.user_requests r ON r.id = ml.request_id
        WHERE ml.urgent_request_id = %s
          AND ml.link_status IN ('suggested', 'confirmed')
        ORDER BY
            CASE ml.link_status WHEN 'confirmed' THEN 0 ELSE 1 END,
            ml.match_score DESC,
            ml.id DESC
        """,
        (urgent_id,),
    )
    return [
        {
            "id": int(r["id"]),
            "request_id": int(r["request_id"]),
            "ref_no": r["ref_no"],
            "name_th": r.get("name_th"),
            "name_en": r.get("name_en"),
            "employee_id": r.get("employee_id"),
            "req_type": r.get("req_type"),
            "request_status": r.get("request_status"),
            "hospital_codes": r.get("hospital_codes") or "",
            "link_status": r["link_status"],
            "match_reason": r.get("match_reason"),
            "match_score": int(r["match_score"]),
            "decided_at": _to_iso(r.get("decided_at")),
            "created_at": _to_iso(r.get("created_at")),
        }
        for r in cursor.fetchall()
    ]


def list_urgent_requests(
    *,
    search_query: str = "",
    status_filter: str = "all",
    match_status_filter: str = "all",
    hospital_code: str | None = None,
    assignee_user_id: int | None = None,
    operator_user_id: int | None = None,
    page: int = 1,
    limit: int = 20,
    dsn: str | None = None,
) -> dict[str, Any]:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        conditions: list[str] = []
        params: list[Any] = []

        if search_query and search_query.strip():
            term = f"%{search_query.strip()}%"
            conditions.append(
                "(ur.urgent_code ILIKE %s OR COALESCE(ur.request_id, '') ILIKE %s "
                "OR COALESCE(ur.name_th, '') ILIKE %s "
                "OR COALESCE(ur.name_en, '') ILIKE %s OR COALESCE(ur.employee_id, '') ILIKE %s "
                "OR COALESCE(ur.provisioned_username, '') ILIKE %s "
                "OR COALESCE(ur.provisioned_email, '') ILIKE %s)"
            )
            params.extend([term] * 7)

        if status_filter and status_filter != "all":
            conditions.append("ur.status = %s")
            params.append(status_filter)

        if match_status_filter and match_status_filter != "all":
            conditions.append("ur.match_status = %s")
            params.append(match_status_filter)

        if hospital_code and hospital_code.strip() and hospital_code != "all":
            conditions.append(
                """
                EXISTS (
                    SELECT 1
                    FROM public.urgent_request_hospitals urh
                    JOIN public.hospitals h ON h.id = urh.hospital_id
                    WHERE urh.urgent_request_id = ur.id
                      AND upper(h.code) = upper(%s)
                )
                """
            )
            params.append(hospital_code.strip())

        if assignee_user_id is not None:
            conditions.append(
                """
                EXISTS (
                    SELECT 1
                    FROM public.urgent_request_assignees ua
                    WHERE ua.urgent_request_id = ur.id
                      AND ua.user_id = %s
                )
                """
            )
            params.append(int(assignee_user_id))

        if operator_user_id is not None:
            conditions.append(
                """
                (
                    EXISTS (
                        SELECT 1
                        FROM public.urgent_request_hospitals urh
                        JOIN public.user_hospitals uh ON uh.hospital_id = urh.hospital_id
                        WHERE urh.urgent_request_id = ur.id
                          AND uh.user_id = %s
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM public.urgent_request_assignees ua
                        WHERE ua.urgent_request_id = ur.id
                          AND ua.user_id = %s
                    )
                    OR ur.created_by = %s
                )
                """
            )
            params.extend([int(operator_user_id)] * 3)

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

        cursor.execute(
            f"SELECT COUNT(*) AS total FROM public.urgent_requests ur {where_clause}",
            params,
        )
        total = int(cursor.fetchone()["total"])
        safe_limit = max(1, min(limit, 200))
        safe_page = max(1, page)
        total_pages = max(1, (total + safe_limit - 1) // safe_limit)
        offset = (safe_page - 1) * safe_limit

        cursor.execute(
            f"""
            SELECT {_base_select_columns()}
            FROM public.urgent_requests ur
            {where_clause}
            ORDER BY ur.created_at DESC, ur.id DESC
            LIMIT %s OFFSET %s
            """,
            params + [safe_limit, offset],
        )
        records = _hydrate_urgent_rows(cursor, [dict(r) for r in cursor.fetchall()])
        return {
            "records": records,
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "total_pages": total_pages,
        }
    finally:
        conn.close()


def user_can_access_urgent_request(
    urgent_id: int, user_id: int, role: str, *, dsn: str | None = None
) -> bool:
    if role in ("admin", "audit"):
        return True
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT 1
            FROM public.urgent_requests ur
            WHERE ur.id = %s
              AND (
                  ur.created_by = %s
                  OR EXISTS (
                      SELECT 1
                      FROM public.urgent_request_hospitals urh
                      JOIN public.user_hospitals uh ON uh.hospital_id = urh.hospital_id
                      WHERE urh.urgent_request_id = ur.id
                        AND uh.user_id = %s
                  )
                  OR EXISTS (
                      SELECT 1
                      FROM public.urgent_request_assignees ua
                      WHERE ua.urgent_request_id = ur.id
                        AND ua.user_id = %s
                  )
              )
            """,
            (urgent_id, user_id, user_id, user_id),
        )
        return cursor.fetchone() is not None
    finally:
        conn.close()


def update_urgent_request(
    urgent_id: int, payload: dict[str, Any], *, dsn: str | None = None
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.urgent_requests WHERE id = %s",
            (urgent_id,),
        )
        if not cursor.fetchone():
            return None

        updates: list[str] = []
        params: list[Any] = []

        if "request_id" in payload:
            updates.append("request_id = %s")
            params.append(_clean_text(payload["request_id"]))
        if "req_type" in payload and payload["req_type"] is not None:
            updates.append("req_type = %s")
            params.append(_normalize_req_type(payload["req_type"]))
        if "name_th" in payload:
            updates.append("name_th = %s")
            params.append(_clean_text(normalize_thai_text(payload["name_th"] or "")))
        if "name_en" in payload:
            updates.append("name_en = %s")
            params.append(_clean_text(payload["name_en"]))
        if "employee_id" in payload:
            emp_id = _clean_emp_id(payload["employee_id"])
            updates.append("employee_id = %s")
            params.append(emp_id)
            updates.append("employee_id_norm = %s")
            params.append(normalize_employee_id(emp_id))
        if "position" in payload:
            updates.append("position = %s")
            params.append(_clean_text(normalize_thai_text(payload["position"] or "")))
        if "department_affil" in payload:
            updates.append("department_affil = %s")
            params.append(
                _clean_text(normalize_thai_text(payload["department_affil"] or ""))
            )
        if "division" in payload:
            updates.append("division = %s")
            params.append(_clean_text(normalize_thai_text(payload["division"] or "")))
        if "department" in payload:
            updates.append("department = %s")
            params.append(_clean_text(normalize_thai_text(payload["department"] or "")))
        if "provisioned_username" in payload:
            updates.append("provisioned_username = %s")
            params.append(_clean_text(payload["provisioned_username"]))
        if "provisioned_email" in payload:
            updates.append("provisioned_email = %s")
            params.append(_clean_text(payload["provisioned_email"]))
        if "additional_info" in payload:
            updates.append("additional_info = %s")
            params.append(
                _clean_text(normalize_thai_text(payload["additional_info"] or ""))
            )

        if updates:
            params.append(urgent_id)
            cursor.execute(
                f"UPDATE public.urgent_requests SET {', '.join(updates)} WHERE id = %s",
                params,
            )

        if "hospital_ids" in payload and payload["hospital_ids"] is not None:
            _sync_hospitals_in_tx(cursor, urgent_id, payload["hospital_ids"])
        if "account_codes" in payload and payload["account_codes"] is not None:
            _sync_accounts_in_tx(cursor, urgent_id, payload["account_codes"])
        if "assignee_ids" in payload and payload["assignee_ids"] is not None:
            _sync_assignees_in_tx(
                cursor, urgent_id, payload["assignee_ids"], source="manual"
            )

        if "request_id" in payload and _clean_text(payload["request_id"]):
            cursor.execute(
                "SELECT match_status FROM public.urgent_requests WHERE id = %s",
                (urgent_id,),
            )
            ms_row = cursor.fetchone()
            if ms_row and ms_row.get("match_status") in ("unmatched", "needs_review"):
                _try_match_by_ref_no_in_tx(cursor, urgent_id, payload["request_id"])

        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def update_urgent_status(
    urgent_id: int,
    new_status: str,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    ensure_db_initialized(dsn)
    settings = get_settings()
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT status, password_ciphertext, password_expires_at FROM public.urgent_requests WHERE id = %s",
            (urgent_id,),
        )
        existing = cursor.fetchone()
        if not existing:
            return None, None
        old_status = str(existing["status"])

        now = datetime.now(UTC)
        if new_status == "completed":
            completed_ttl = now + timedelta(
                days=max(1, settings.URGENT_PASSWORD_COMPLETED_RETENTION_DAYS)
            )
            current_exp = _parse_dt(existing.get("password_expires_at"))
            next_exp = (
                min(current_exp, completed_ttl)
                if current_exp is not None
                else completed_ttl
            )
            cursor.execute(
                """
                UPDATE public.urgent_requests
                SET status = %s,
                    completed_by = %s,
                    completed_at = %s,
                    password_expires_at = CASE
                        WHEN password_ciphertext IS NOT NULL THEN %s
                        ELSE password_expires_at
                    END
                WHERE id = %s
                """,
                (new_status, actor_user_id, now, next_exp, urgent_id),
            )
        else:
            cursor.execute(
                """
                UPDATE public.urgent_requests
                SET status = %s,
                    completed_by = NULL,
                    completed_at = NULL
                WHERE id = %s
                """,
                (new_status, urgent_id),
            )

        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item, old_status
    finally:
        conn.close()


def set_urgent_pdf_metadata(
    urgent_id: int,
    *,
    storage_key: str,
    original_name: str,
    size_bytes: int,
    sha256: str,
    dsn: str | None = None,
) -> tuple[str | None, dict[str, Any] | None]:
    """Updates PDF metadata and returns (previous_storage_key, updated_record)."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT pdf_storage_key FROM public.urgent_requests WHERE id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None, None
        old_key = row.get("pdf_storage_key")
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET pdf_storage_key = %s,
                pdf_original_name = %s,
                pdf_size_bytes = %s,
                pdf_sha256 = %s,
                pdf_uploaded_at = CURRENT_TIMESTAMP
            WHERE id = %s
            """,
            (storage_key, original_name, size_bytes, sha256, urgent_id),
        )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return old_key, item
    finally:
        conn.close()


def get_urgent_pdf_metadata(
    urgent_id: int, *, dsn: str | None = None
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT pdf_storage_key, pdf_original_name, pdf_size_bytes, pdf_sha256
            FROM public.urgent_requests
            WHERE id = %s
            """,
            (urgent_id,),
        )
        row = cursor.fetchone()
        return dict(row) if row and row.get("pdf_storage_key") else None
    finally:
        conn.close()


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


def lookup_portal_request_by_ref_no(
    ref_no: str,
    *,
    exclude_urgent_id: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Looks up a portal user_request by Ref No and checks if it was already completed/matched."""
    cleaned = _clean_text(ref_no)
    if not cleaned:
        return {
            "found": False,
            "request": None,
            "already_completed": False,
            "already_matched_urgent_code": None,
        }

    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT r.id, r.ref_no, r.name_th, r.name_en, r.employee_id, r.req_type, r.status,
                   (
                       SELECT ur.urgent_code
                       FROM public.urgent_match_links ml
                       JOIN public.urgent_requests ur ON ur.id = ml.urgent_request_id
                       WHERE ml.request_id = r.id
                         AND ml.link_status = 'confirmed'
                         AND (%s::BIGINT IS NULL OR ur.id <> %s::BIGINT)
                       LIMIT 1
                   ) AS matched_urgent_code
            FROM public.user_requests r
            WHERE upper(btrim(r.ref_no)) = upper(btrim(%s))
            ORDER BY r.id DESC
            LIMIT 1
            """,
            (exclude_urgent_id, exclude_urgent_id, cleaned),
        )
        row = cursor.fetchone()
        if not row:
            return {
                "found": False,
                "request": None,
                "already_completed": False,
                "already_matched_urgent_code": None,
            }
        return {
            "found": True,
            "request": {
                "id": int(row["id"]),
                "ref_no": row["ref_no"],
                "name_th": row.get("name_th"),
                "name_en": row.get("name_en"),
                "employee_id": row.get("employee_id"),
                "req_type": row.get("req_type"),
                "status": row.get("status"),
            },
            "already_completed": str(row.get("status") or "") == "completed",
            "already_matched_urgent_code": row.get("matched_urgent_code"),
        }
    finally:
        conn.close()


def run_urgent_match_pass(*, dsn: str | None = None) -> dict[str, int]:
    """
    Matches unmatched/needs_review urgent_requests against user_requests using:
      - Ref No (score 100): exact case-insensitive match of urgent_requests.request_id = user_requests.ref_no
      - Exact (score 100): employee_id_norm + shared hospital_id + matching req_type (not 'ไม่ระบุ')
      - Partial (score 70): employee_id_norm + shared hospital_id (different or unspecified req_type)

    Idempotent:
      - Never touches confirmed, rejected, or unlinked pairs in urgent_match_links
      - Never matches a user_request that is already confirmed on another urgent request
    """
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    stats = {"checked": 0, "auto_matched": 0, "needs_review": 0, "new_suggestions": 0}
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ur.id, ur.request_id, ur.employee_id_norm, ur.req_type, ur.match_status
            FROM public.urgent_requests ur
            WHERE ur.match_status IN ('unmatched', 'needs_review')
              AND ur.status <> 'cancelled'
              AND (
                  (ur.request_id IS NOT NULL AND btrim(ur.request_id) <> '')
                  OR (ur.employee_id_norm IS NOT NULL AND ur.employee_id_norm <> '')
              )
            ORDER BY ur.id ASC
            """
        )
        urgent_rows = [dict(r) for r in cursor.fetchall()]

        for ur in urgent_rows:
            urgent_id = int(ur["id"])
            request_id_text = ur.get("request_id")
            emp_norm = str(ur["employee_id_norm"] or "")
            req_type = str(ur["req_type"] or "ไม่ระบุ")
            stats["checked"] += 1

            # Priority 1: Exact match by request_id (Ref No)
            if request_id_text and _try_match_by_ref_no_in_tx(
                cursor, urgent_id, request_id_text
            ):
                stats["auto_matched"] += 1
                continue

            if not emp_norm:
                continue

            cursor.execute(
                "SELECT hospital_id FROM public.urgent_request_hospitals WHERE urgent_request_id = %s",
                (urgent_id,),
            )
            hosp_ids = [int(h["hospital_id"]) for h in cursor.fetchall()]
            if not hosp_ids:
                continue

            # Find eligible portal requests sharing employee_id_norm & at least one hospital
            cursor.execute(
                """
                SELECT r.id, r.req_type
                FROM public.user_requests r
                WHERE regexp_replace(upper(COALESCE(r.employee_id, '')), '[^A-Z0-9]', '', 'g') = %s
                  AND EXISTS (
                      SELECT 1
                      FROM public.request_hospitals rh
                      WHERE rh.request_id = r.id
                        AND rh.hospital_id = ANY(%s)
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM public.urgent_match_links ml_conf
                      WHERE ml_conf.request_id = r.id
                        AND ml_conf.link_status = 'confirmed'
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM public.urgent_match_links ml_block
                      WHERE ml_block.urgent_request_id = %s
                        AND ml_block.request_id = r.id
                        AND ml_block.link_status IN ('rejected', 'unlinked')
                  )
                ORDER BY r.created_at DESC, r.id DESC
                """,
                (emp_norm, hosp_ids, urgent_id),
            )
            candidates = [dict(c) for c in cursor.fetchall()]
            if not candidates:
                continue

            exact = [
                c
                for c in candidates
                if req_type != "ไม่ระบุ" and str(c.get("req_type") or "") == req_type
            ]

            if len(exact) == 1 and len(candidates) == 1:
                req_id = int(exact[0]["id"])
                cursor.execute(
                    """
                    INSERT INTO public.urgent_match_links (
                        urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
                    )
                    VALUES (%s, %s, 'confirmed', 'emp_id+hospital+req_type', 100, CURRENT_TIMESTAMP)
                    ON CONFLICT (urgent_request_id, request_id)
                    DO UPDATE SET link_status = 'confirmed',
                                  match_reason = EXCLUDED.match_reason,
                                  match_score = EXCLUDED.match_score,
                                  decided_at = CURRENT_TIMESTAMP
                    WHERE public.urgent_match_links.link_status = 'suggested'
                    """,
                    (urgent_id, req_id),
                )
                if cursor.rowcount > 0:
                    cursor.execute(
                        """
                        UPDATE public.urgent_requests
                        SET match_status = 'matched',
                            matched_request_id = %s,
                            matched_at = CURRENT_TIMESTAMP,
                            matched_by = NULL
                        WHERE id = %s
                        """,
                        (req_id, urgent_id),
                    )
                    stats["auto_matched"] += 1
            else:
                target_list = exact if exact else candidates
                added_any = False
                for c in target_list[:10]:
                    req_id = int(c["id"])
                    is_exact = (
                        req_type != "ไม่ระบุ" and str(c.get("req_type") or "") == req_type
                    )
                    reason = (
                        "emp_id+hospital+req_type" if is_exact else "emp_id+hospital"
                    )
                    score = 100 if is_exact else 70
                    cursor.execute(
                        """
                        INSERT INTO public.urgent_match_links (
                            urgent_request_id, request_id, link_status, match_reason, match_score
                        )
                        VALUES (%s, %s, 'suggested', %s, %s)
                        ON CONFLICT (urgent_request_id, request_id) DO NOTHING
                        """,
                        (urgent_id, req_id, reason, score),
                    )
                    if cursor.rowcount > 0:
                        added_any = True
                        stats["new_suggestions"] += 1

                cursor.execute(
                    """
                    UPDATE public.urgent_requests
                    SET match_status = 'needs_review'
                    WHERE id = %s AND match_status = 'unmatched'
                    """,
                    (urgent_id,),
                )
                if added_any:
                    stats["needs_review"] += 1

        conn.commit()
        return stats
    finally:
        conn.close()


def confirm_urgent_match(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any]:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        # Reject conflicting existing link check via unique index / explicit check
        cursor.execute(
            """
            SELECT urgent_request_id FROM public.urgent_match_links
            WHERE request_id = %s AND link_status = 'confirmed' AND urgent_request_id <> %s
            """,
            (request_id, urgent_id),
        )
        if cursor.fetchone():
            raise ValueError(
                "This portal request is already matched to another urgent request"
            )

        cursor.execute(
            """
            INSERT INTO public.urgent_match_links (
                urgent_request_id, request_id, link_status, match_reason, match_score, decided_by, decided_at
            )
            VALUES (%s, %s, 'confirmed', 'manual_confirm', 100, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (urgent_request_id, request_id)
            DO UPDATE SET link_status = 'confirmed',
                          decided_by = EXCLUDED.decided_by,
                          decided_at = CURRENT_TIMESTAMP
            """,
            (urgent_id, request_id, actor_user_id),
        )
        # Clear any other suggested links for this urgent request
        cursor.execute(
            """
            UPDATE public.urgent_match_links
            SET link_status = 'rejected', decided_by = %s, decided_at = CURRENT_TIMESTAMP
            WHERE urgent_request_id = %s
              AND request_id <> %s
              AND link_status = 'suggested'
            """,
            (actor_user_id, urgent_id, request_id),
        )
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET match_status = 'matched',
                matched_request_id = %s,
                matched_at = CURRENT_TIMESTAMP,
                matched_by = %s
            WHERE id = %s
            """,
            (request_id, actor_user_id, urgent_id),
        )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def reject_urgent_match_candidate(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.urgent_match_links
            SET link_status = 'rejected', decided_by = %s, decided_at = CURRENT_TIMESTAMP
            WHERE urgent_request_id = %s AND request_id = %s AND link_status = 'suggested'
            """,
            (actor_user_id, urgent_id, request_id),
        )
        # Recompute match_status if no suggested left
        cursor.execute(
            """
            SELECT COUNT(*) AS cnt FROM public.urgent_match_links
            WHERE urgent_request_id = %s AND link_status = 'suggested'
            """,
            (urgent_id,),
        )
        remaining = int(cursor.fetchone()["cnt"])
        if remaining == 0:
            cursor.execute(
                """
                UPDATE public.urgent_requests
                SET match_status = 'unmatched'
                WHERE id = %s AND match_status = 'needs_review'
                """,
                (urgent_id,),
            )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        item = _hydrate_urgent_rows(cursor, [dict(row)])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def unlink_urgent_match(
    urgent_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT matched_request_id FROM public.urgent_requests WHERE id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        matched_req_id = row.get("matched_request_id")
        if matched_req_id is not None:
            cursor.execute(
                """
                UPDATE public.urgent_match_links
                SET link_status = 'unlinked', decided_by = %s, decided_at = CURRENT_TIMESTAMP
                WHERE urgent_request_id = %s AND request_id = %s AND link_status = 'confirmed'
                """,
                (actor_user_id, urgent_id, int(matched_req_id)),
            )
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET match_status = 'unmatched',
                matched_request_id = NULL,
                matched_at = NULL,
                matched_by = NULL
            WHERE id = %s
            """,
            (urgent_id,),
        )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def delete_urgent_request(
    urgent_id: int, *, dsn: str | None = None
) -> dict[str, Any] | None:
    """Deletes an urgent request (cascading to child tables) and returns metadata for cleanup."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            DELETE FROM public.urgent_requests
            WHERE id = %s
            RETURNING id, urgent_code, pdf_storage_key
            """,
            (urgent_id,),
        )
        row = cursor.fetchone()
        conn.commit()
        return dict(row) if row else None
    finally:
        conn.close()
