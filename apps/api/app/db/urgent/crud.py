"""CRUD, status, access-check, and PDF metadata operations for urgent requests."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from ...core.config import get_settings
from ...form_parser import normalize_thai_text
from ..common import _clean_emp_id, _clean_text, _normalize_req_type
from ..connection import ensure_db_initialized, get_db_connection
from .hydration import (
    _base_select_columns,
    _generate_urgent_code,
    _hydrate_urgent_rows,
    _parse_dt,
    _sync_accounts_in_tx,
    _sync_assignees_in_tx,
    _sync_hospitals_in_tx,
    normalize_employee_id,
)
from .matching import _get_match_candidates_in_tx, _try_match_by_ref_no_in_tx

logger = logging.getLogger(__name__)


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
