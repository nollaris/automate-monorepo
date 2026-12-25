"""Request read models: hydration, filtering, pagination, and summaries."""

from typing import Any

import psycopg

from .common import (
    ACCOUNT_TYPE_KEY_MAP,
    COLUMNS,
    natural_sort_key,
)
from .connection import ensure_db_initialized, get_db_connection
from .security import decrypt_citizen_id


def _hydrate_requests(
    cursor: psycopg.Cursor[Any],
    rows: list[dict[str, Any]],
    include_history: bool = False,
) -> list[dict[str, Any]]:
    if not rows:
        return []

    req_ids = [r["id"] for r in rows]

    # Batch-fetch affiliated hospitals
    cursor.execute(
        """
        SELECT rh.request_id, h.code, h.name_th, h.hospital_group
        FROM public.request_hospitals rh
        INNER JOIN public.hospitals h ON h.id = rh.hospital_id
        WHERE rh.request_id = ANY(%s)
        ORDER BY rh.id ASC
        """,
        (req_ids,),
    )
    hosp_map: dict[int, list[dict[str, str]]] = {}
    for hr in cursor.fetchall():
        hosp_map.setdefault(hr["request_id"], []).append(
            {
                "code": hr["code"],
                "name_th": hr["name_th"],
                "hospital_group": hr["hospital_group"],
            }
        )

    # Batch-fetch requested account types
    cursor.execute(
        """
        SELECT ra.request_id, at.code, at.name_th, ra.raw_value
        FROM public.request_accounts ra
        INNER JOIN public.account_types at ON at.id = ra.account_type_id
        WHERE ra.request_id = ANY(%s)
        ORDER BY at.sort_order ASC
        """,
        (req_ids,),
    )
    acc_map: dict[int, list[dict[str, Any]]] = {}
    acc_raw_map: dict[int, dict[str, str]] = {}
    for ar in cursor.fetchall():
        rid = ar["request_id"]
        acc_map.setdefault(rid, []).append(
            {
                "code": ar["code"],
                "display_name": ar["name_th"],
                "is_requested": True,
                "notes": ar["raw_value"],
            }
        )
        form_key = ACCOUNT_TYPE_KEY_MAP.get(ar["code"])
        if form_key:
            acc_raw_map.setdefault(rid, {})[form_key] = ar["raw_value"]

    history_map: dict[int, list[dict[str, Any]]] = {}
    if include_history:
        cursor.execute(
            """
            SELECT request_id, from_status, to_status, changed_by,
                   changed_by_username, changed_at, note
            FROM public.request_status_history
            WHERE request_id = ANY(%s)
            ORDER BY changed_at ASC, id ASC
            """,
            (req_ids,),
        )
        for hs in cursor.fetchall():
            history_map.setdefault(hs["request_id"], []).append(
                {
                    "from_status": hs["from_status"],
                    "to_status": hs["to_status"],
                    "changed_by": hs["changed_by"],
                    "changed_by_username": hs["changed_by_username"],
                    "changed_at": hs["changed_at"],
                    "note": hs["note"],
                }
            )

    # Batch-fetch assigned users
    cursor.execute(
        """
        SELECT ra.request_id, ra.user_id, su.username,
               COALESCE(su.full_name, '') AS full_name,
               ra.assignment_source, ra.assigned_at
        FROM public.request_assignees ra
        INNER JOIN public.system_users su ON su.id = ra.user_id
        WHERE ra.request_id = ANY(%s)
        ORDER BY ra.assigned_at ASC, ra.id ASC
        """,
        (req_ids,),
    )
    assignee_map: dict[int, list[dict[str, Any]]] = {}
    for asg in cursor.fetchall():
        assignee_map.setdefault(asg["request_id"], []).append(
            {
                "user_id": asg["user_id"],
                "username": asg["username"],
                "full_name": asg["full_name"],
                "assignment_source": asg["assignment_source"],
                "assigned_at": asg["assigned_at"],
            }
        )

    results: list[dict[str, Any]] = []
    for row in rows:
        rid = row["id"]
        hospitals = hosp_map.get(rid, [])
        accounts = acc_map.get(rid, [])
        raw_acc = acc_raw_map.get(rid, {})
        cid_last4 = row.get("citizen_id_last4")
        full_cid = decrypt_citizen_id(row.get("citizen_id")) or ""

        record: dict[str, Any] = {
            "Ref No": row["ref_no"] or "",
            "ประเภทการขอ": row["req_type"] or "",
            "ชื่อผู้ขอ (ภาษาไทย)": row["name_th"] or "",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": row["name_en"] or "",
            "รหัสพนักงานผู้ขอ": row["employee_id"] or "",
            "เลขที่บัตรประชาชน": full_cid,
            "citizen_id_last4": cid_last4,
            "ตำแหน่ง": row["position"] or "",
            "สังกัด": row["department_affil"] or "",
            "ฝ่าย": row["division"] or "",
            "แผนก": row["department"] or "",
            "Domain Phyathai (AD)": raw_acc.get("Domain Phyathai (AD)", ""),
            "E-mail (มีค่าใช้จ่าย)": raw_acc.get("E-mail (มีค่าใช้จ่าย)", ""),
            "External Web App": raw_acc.get("External Web App", ""),
            "Internet": raw_acc.get("Internet", ""),
            "VPN (เฉพาะรังสีแพทย์)": raw_acc.get("VPN (เฉพาะรังสีแพทย์)", ""),
            "ข้อมูลเพิ่มเติม": row["additional_info"] or "",
            "ชื่อผู้เขียน (ภาษาไทย)": row.get("submitter_name_th") or "",
            "ชื่อผู้เขียน (ภาษาอังกฤษ)": row.get("submitter_name_en") or "",
            "รหัสพนักงานผู้เขียน": row.get("submitter_employee_id") or "",
            "proxy_parse_warning": row.get("proxy_parse_warning") or "",
            "โรงพยาบาล": ", ".join(h["name_th"] for h in hospitals),
            "hospitals": hospitals,
            "accounts": accounts,
            "assignees": assignee_map.get(rid, []),
            "_id": rid,
            "id": rid,
            "_created_at": row["created_at"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "_status": row.get("status") or "pending",
            "status": row.get("status") or "pending",
            "completed_by": row.get("completed_by"),
            "completed_by_username": row.get("completed_by_username"),
            "completed_at": row.get("completed_at"),
            "auto_closed": bool(row.get("auto_closed", False)),
            "auto_closed_at": row.get("auto_closed_at"),
            "auto_closed_reason": row.get("auto_closed_reason") or "",
            "manually_edited_fields": list(row.get("manually_edited_fields") or []),
        }
        if include_history:
            record["status_history"] = history_map.get(rid, [])
        results.append(record)

    return results


SCOPE_TO_ACCOUNT_CODE: dict[str, str] = {
    "ad": "AD",
    "email": "EMAIL",
    "internet": "INTERNET",
    "webapp": "EXT_WEB_APP",
    "ext_web_app": "EXT_WEB_APP",
    "vpn": "VPN",
}


def get_request_filter_options(
    operator_user_id: int | None = None, dsn: str | None = None
) -> dict[str, Any]:
    """Returns hospital and scope (account type) filter options from PostgreSQL."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if operator_user_id is not None:
            cursor.execute(
                """
                SELECT h.code, h.name_th, h.name_en, h.hospital_group
                FROM public.hospitals h
                INNER JOIN public.user_hospitals uh ON uh.hospital_id = h.id
                WHERE uh.user_id = %s
                ORDER BY h.name_th ASC
                """,
                (operator_user_id,),
            )
        else:
            cursor.execute(
                """
                SELECT code, name_th, name_en, hospital_group
                FROM public.hospitals
                ORDER BY name_th ASC
                """
            )
        hospitals = [dict(row) for row in cursor.fetchall()]

        cursor.execute(
            """
            SELECT code, name_th, name_en, sort_order
            FROM public.account_types
            ORDER BY sort_order ASC, code ASC
            """
        )
        scopes = [dict(row) for row in cursor.fetchall()]

        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role
            FROM public.system_users
            WHERE is_active = TRUE
            ORDER BY username ASC
            """
        )
        assignees = [dict(row) for row in cursor.fetchall()]

        return {
            "hospitals": hospitals,
            "scopes": scopes,
            "assignees": assignees,
        }
    finally:
        conn.close()


def _build_request_filter_clauses(
    *,
    search_query: str | None = None,
    status_filter: str | None = None,
    scope_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
) -> tuple[list[str], list[Any]]:
    """Builds parameterized SQL WHERE clauses for `public.user_requests ur`."""
    clauses: list[str] = []
    params: list[Any] = []

    if assigned_user_id is not None:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM public.request_assignees req_a
                WHERE req_a.request_id = ur.id
                  AND req_a.user_id = %s
            )"""
        )
        params.append(assigned_user_id)

    if operator_user_id is not None:
        clauses.append(
            """EXISTS (
                SELECT 1
                FROM public.request_hospitals rh
                INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
                WHERE rh.request_id = ur.id
                  AND uh.user_id = %s
            )"""
        )
        params.append(operator_user_id)

    if status_filter in ("pending", "completed"):
        clauses.append("COALESCE(ur.status, 'pending') = %s")
        params.append(status_filter)

    if scope_filter and scope_filter != "all":
        account_code = SCOPE_TO_ACCOUNT_CODE.get(scope_filter.lower())
        if account_code:
            clauses.append(
                """EXISTS (
                    SELECT 1 FROM public.request_accounts ra
                    JOIN public.account_types at ON at.id = ra.account_type_id
                    WHERE ra.request_id = ur.id
                      AND UPPER(COALESCE(ra.raw_value, '')) NOT IN ('', 'N', 'NO', 'FALSE', '0')
                      AND at.code = %s
                )"""
            )
            params.append(account_code)

    if hospital_filter and hospital_filter != "all":
        clean_hosp = hospital_filter.strip()
        if clean_hosp:
            clauses.append(
                """EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND UPPER(h.code) = UPPER(%s)
                )"""
            )
            params.append(clean_hosp)

    if search_query:
        sq = f"%{search_query.strip()}%"
        clauses.append(
            """(
                ur.ref_no ILIKE %s OR
                COALESCE(ur.name_th, '') ILIKE %s OR
                COALESCE(ur.name_en, '') ILIKE %s OR
                COALESCE(ur.employee_id, '') ILIKE %s OR
                COALESCE(ur.department, '') ILIKE %s OR
                COALESCE(ur.division, '') ILIKE %s OR
                ur.req_type ILIKE %s OR
                COALESCE(ur.additional_info, '') ILIKE %s OR
                COALESCE(ur.submitter_name_th, '') ILIKE %s OR
                COALESCE(ur.submitter_name_en, '') ILIKE %s OR
                COALESCE(ur.submitter_employee_id, '') ILIKE %s OR
                EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND (h.name_th ILIKE %s OR h.code ILIKE %s)
                )
            )"""
        )
        params.extend([sq] * 13)

    return clauses, params


def get_all_records(
    search_query: str | None = None,
    status_filter: str | None = None,
    scope_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Retrieves normalized request records formatted for backward compatibility + v2 metadata."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        clauses, params = _build_request_filter_clauses(
            search_query=search_query,
            status_filter=status_filter,
            scope_filter=scope_filter,
            hospital_filter=hospital_filter,
            assigned_user_id=assigned_user_id,
            operator_user_id=operator_user_id,
        )
        where_clause = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            {where_clause}
        """

        cursor.execute(sql, params)
        rows = cursor.fetchall()
        results = _hydrate_requests(cursor, rows, include_history=False)
    finally:
        conn.close()

    results.sort(key=lambda r: natural_sort_key(r.get("Ref No", "")))
    return results


def get_paginated_records(
    search_query: str | None = None,
    status_filter: str = "all",
    scope_filter: str = "all",
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
    page: int = 1,
    limit: int = 20,
    sort_by: str = "ref_no",
    order: str = "asc",
    dsn: str | None = None,
) -> dict[str, Any]:
    all_records = get_all_records(
        search_query=search_query,
        status_filter=status_filter,
        scope_filter=scope_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
        dsn=dsn,
    )
    reverse = order.lower() == "desc"

    if sort_by in ("ref_no", "Ref No"):
        all_records.sort(
            key=lambda r: natural_sort_key(r.get("Ref No", "")), reverse=reverse
        )
    elif sort_by in ("created_at", "updated_at", "status", "โรงพยาบาล"):
        all_records.sort(key=lambda r: str(r.get(sort_by, "")), reverse=reverse)
    elif sort_by in COLUMNS:
        all_records.sort(key=lambda r: str(r.get(sort_by, "")), reverse=reverse)

    total = len(all_records)
    safe_page = max(1, page)
    safe_limit = max(1, min(limit, 200))
    total_pages = (total + safe_limit - 1) // safe_limit if total > 0 else 0

    start_idx = (safe_page - 1) * safe_limit
    end_idx = start_idx + safe_limit
    records_slice = all_records[start_idx:end_idx]

    return {
        "records": records_slice,
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
        "total_pages": total_pages,
        "columns": COLUMNS,
    }


def get_requests_summary(
    search_query: str | None = None,
    status_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Returns aggregate counts and top 10 recent records (pending first, then newest)."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        clauses, params = _build_request_filter_clauses(
            search_query=search_query,
            status_filter=status_filter,
            hospital_filter=hospital_filter,
            assigned_user_id=assigned_user_id,
            operator_user_id=operator_user_id,
        )
        where_clause = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        cursor.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE ur.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE COALESCE(ur.status, 'pending') <> 'completed') AS pending,
                COUNT(*) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND NOT EXISTS (
                          SELECT 1 FROM public.request_assignees ra_u
                          WHERE ra_u.request_id = ur.id
                      )
                ) AS unassigned_pending,
                COUNT(*) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND COALESCE(TRIM(ur.proxy_parse_warning), '') <> ''
                ) AS proxy_warning_count,
                MIN(ur.created_at) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                ) AS oldest_pending_at
            FROM public.user_requests ur
            {where_clause}
            """,
            params,
        )
        counts_row = cursor.fetchone() or {}

        cursor.execute(
            f"""
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            {where_clause}
            ORDER BY
                (CASE WHEN COALESCE(ur.status, 'pending') = 'pending' THEN 0 ELSE 1 END) ASC,
                ur.created_at DESC NULLS LAST,
                ur.id DESC
            LIMIT 10
            """,
            params,
        )
        recent_rows = cursor.fetchall()
        recent_records = _hydrate_requests(cursor, recent_rows, include_history=False)

        cursor.execute(
            f"""
            SELECT
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'AD' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS ad,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'EMAIL' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS mailbox,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'INTERNET' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS internet,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'EXT_WEB_APP' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS webapp,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'VPN' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS vpn,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND at.code = 'AD' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS pending_ad,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND at.code = 'EMAIL' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS pending_mailbox,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND at.code = 'INTERNET' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS pending_internet,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND at.code = 'EXT_WEB_APP' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS pending_webapp,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE COALESCE(ur.status, 'pending') <> 'completed'
                      AND at.code = 'VPN' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS pending_vpn
            FROM public.user_requests ur
            LEFT JOIN public.request_accounts ra ON ra.request_id = ur.id
            LEFT JOIN public.account_types at ON at.id = ra.account_type_id
            {where_clause}
            """,
            params,
        )
        ent_row = cursor.fetchone() or {}

        daily_where = (
            f"{where_clause} AND ur.created_at IS NOT NULL"
            if where_clause
            else "WHERE ur.created_at IS NOT NULL"
        )
        cursor.execute(
            f"""
            SELECT
                TO_CHAR((ur.created_at AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD') AS date_key,
                COUNT(*) FILTER (WHERE ur.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE COALESCE(ur.status, 'pending') <> 'completed') AS pending,
                COUNT(*) AS total
            FROM public.user_requests ur
            {daily_where}
            GROUP BY 1
            ORDER BY 1 DESC
            LIMIT 7
            """,
            params,
        )
        daily_rows = list(reversed(cursor.fetchall()))

        raw_oldest_pending = counts_row.get("oldest_pending_at")
        oldest_pending_at = (
            raw_oldest_pending.isoformat()
            if hasattr(raw_oldest_pending, "isoformat")
            else (str(raw_oldest_pending) if raw_oldest_pending else None)
        )

        return {
            "total": int(counts_row.get("total") or 0),
            "completed": int(counts_row.get("completed") or 0),
            "pending": int(counts_row.get("pending") or 0),
            "unassigned_pending": int(counts_row.get("unassigned_pending") or 0),
            "proxy_warning_count": int(counts_row.get("proxy_warning_count") or 0),
            "oldest_pending_at": oldest_pending_at,
            "entitlement_counts": {
                "ad": int(ent_row.get("ad") or 0),
                "mailbox": int(ent_row.get("mailbox") or 0),
                "internet": int(ent_row.get("internet") or 0),
                "webapp": int(ent_row.get("webapp") or 0),
                "vpn": int(ent_row.get("vpn") or 0),
            },
            "pending_entitlement_counts": {
                "ad": int(ent_row.get("pending_ad") or 0),
                "mailbox": int(ent_row.get("pending_mailbox") or 0),
                "internet": int(ent_row.get("pending_internet") or 0),
                "webapp": int(ent_row.get("pending_webapp") or 0),
                "vpn": int(ent_row.get("pending_vpn") or 0),
            },
            "daily_intake": [
                {
                    "date_key": row["date_key"],
                    "completed": int(row.get("completed") or 0),
                    "pending": int(row.get("pending") or 0),
                    "total": int(row.get("total") or 0),
                }
                for row in daily_rows
            ],
            "recent_records": recent_records,
        }
    finally:
        conn.close()


def is_user_assigned_to_request(
    ref_no: str, user_id: int, dsn: str | None = None
) -> bool:
    """Checks whether the given user_id is assigned to the request identified by id or ref_no."""
    ensure_db_initialized(dsn)
    clean = (ref_no or "").strip()
    where_sql, param = (
        ("ur.id = %s", int(clean)) if clean.isdigit() else ("ur.ref_no = %s", clean)
    )
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT 1
            FROM public.user_requests ur
            INNER JOIN public.request_assignees ra ON ra.request_id = ur.id
            WHERE {where_sql}
              AND ra.user_id = %s
            LIMIT 1
            """,
            (param, user_id),
        )
        return cursor.fetchone() is not None
    finally:
        conn.close()


def does_user_cover_request_hospital(
    ref_no: str, user_id: int, dsn: str | None = None
) -> bool:
    """Checks whether the given user_id is assigned to at least one hospital on the request."""
    ensure_db_initialized(dsn)
    clean = (ref_no or "").strip()
    where_sql, param = (
        ("ur.id = %s", int(clean)) if clean.isdigit() else ("ur.ref_no = %s", clean)
    )
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT 1
            FROM public.user_requests ur
            INNER JOIN public.request_hospitals rh ON rh.request_id = ur.id
            INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
            WHERE {where_sql}
              AND uh.user_id = %s
            LIMIT 1
            """,
            (param, user_id),
        )
        return cursor.fetchone() is not None
    finally:
        conn.close()
