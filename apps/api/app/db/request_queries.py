"""Request read models: hydration, filtering, pagination, and summaries via SQLAlchemy 2.0 Async."""

from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .common import ACCOUNT_TYPE_KEY_MAP, COLUMNS, natural_sort_key
from .engine import ensure_db_initialized, get_session_context, normalize_row
from .security import decrypt_citizen_id

SCOPE_TO_ACCOUNT_CODE: dict[str, str] = {
    "ad": "AD",
    "email": "EMAIL",
    "internet": "INTERNET",
    "webapp": "EXT_WEB_APP",
    "ext_web_app": "EXT_WEB_APP",
    "vpn": "VPN",
}


async def _hydrate_requests(
    session: AsyncSession,
    rows: list[dict[str, Any]],
    include_history: bool = False,
) -> list[dict[str, Any]]:
    if not rows:
        return []

    req_ids = [int(r["id"]) for r in rows]

    hosp_res = await session.execute(
        text(
            """
            SELECT rh.request_id, h.code, h.name_th, h.hospital_group
            FROM public.request_hospitals rh
            INNER JOIN public.hospitals h ON h.id = rh.hospital_id
            WHERE rh.request_id = ANY(:req_ids)
            ORDER BY rh.id ASC
            """
        ),
        {"req_ids": req_ids},
    )
    hosp_map: dict[int, list[dict[str, str]]] = {}
    for hr in hosp_res.mappings().all():
        hosp_map.setdefault(int(hr["request_id"]), []).append(
            {
                "code": hr["code"],
                "name_th": hr["name_th"],
                "hospital_group": hr["hospital_group"],
            }
        )

    acc_res = await session.execute(
        text(
            """
            SELECT ra.request_id, at.code, at.name_th, ra.raw_value
            FROM public.request_accounts ra
            INNER JOIN public.account_types at ON at.id = ra.account_type_id
            WHERE ra.request_id = ANY(:req_ids)
            ORDER BY at.sort_order ASC
            """
        ),
        {"req_ids": req_ids},
    )
    acc_map: dict[int, list[dict[str, Any]]] = {}
    acc_raw_map: dict[int, dict[str, str]] = {}
    for ar in acc_res.mappings().all():
        rid = int(ar["request_id"])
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
        hist_res = await session.execute(
            text(
                """
                SELECT request_id, from_status, to_status, changed_by,
                       changed_by_username, changed_at, note
                FROM public.request_status_history
                WHERE request_id = ANY(:req_ids)
                ORDER BY changed_at ASC, id ASC
                """
            ),
            {"req_ids": req_ids},
        )
        for hs in hist_res.mappings().all():
            h_norm = normalize_row(hs)
            history_map.setdefault(int(h_norm["request_id"]), []).append(
                {
                    "from_status": h_norm["from_status"],
                    "to_status": h_norm["to_status"],
                    "changed_by": h_norm["changed_by"],
                    "changed_by_username": h_norm["changed_by_username"],
                    "changed_at": h_norm["changed_at"],
                    "note": h_norm["note"],
                }
            )

    asg_res = await session.execute(
        text(
            """
            SELECT ra.request_id, ra.user_id, su.username,
                   COALESCE(su.full_name, '') AS full_name,
                   ra.assignment_source, ra.assigned_at
            FROM public.request_assignees ra
            INNER JOIN public.system_users su ON su.id = ra.user_id
            WHERE ra.request_id = ANY(:req_ids)
            ORDER BY ra.assigned_at ASC, ra.id ASC
            """
        ),
        {"req_ids": req_ids},
    )
    assignee_map: dict[int, list[dict[str, Any]]] = {}
    for asg in asg_res.mappings().all():
        a_norm = normalize_row(asg)
        assignee_map.setdefault(int(a_norm["request_id"]), []).append(
            {
                "user_id": a_norm["user_id"],
                "username": a_norm["username"],
                "full_name": a_norm["full_name"],
                "assignment_source": a_norm["assignment_source"],
                "assigned_at": a_norm["assigned_at"],
            }
        )

    results: list[dict[str, Any]] = []
    for row in rows:
        rid = int(row["id"])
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


async def get_request_filter_options(
    operator_user_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns hospital, scope (account type), and assignee filter options from PostgreSQL."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        if operator_user_id is not None:
            h_res = await s.execute(
                text(
                    """
                    SELECT h.code, h.name_th, h.name_en, h.hospital_group
                    FROM public.hospitals h
                    INNER JOIN public.user_hospitals uh ON uh.hospital_id = h.id
                    WHERE uh.user_id = :operator_user_id
                    ORDER BY h.name_th ASC
                    """
                ),
                {"operator_user_id": operator_user_id},
            )
        else:
            h_res = await s.execute(
                text(
                    """
                    SELECT code, name_th, name_en, hospital_group
                    FROM public.hospitals
                    ORDER BY name_th ASC
                    """
                )
            )
        hospitals = [dict(r) for r in h_res.mappings().all()]

        sc_res = await s.execute(
            text(
                """
                SELECT code, name_th, name_en, sort_order
                FROM public.account_types
                ORDER BY sort_order ASC, code ASC
                """
            )
        )
        scopes = [dict(r) for r in sc_res.mappings().all()]

        as_res = await s.execute(
            text(
                """
                SELECT id, username, COALESCE(full_name, '') AS full_name, role
                FROM public.system_users
                WHERE is_active = TRUE
                ORDER BY username ASC
                """
            )
        )
        assignees = [dict(r) for r in as_res.mappings().all()]

        return {
            "hospitals": hospitals,
            "scopes": scopes,
            "assignees": assignees,
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


def _build_request_filter_clauses(
    *,
    search_query: str | None = None,
    status_filter: str | None = None,
    scope_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
) -> tuple[list[str], dict[str, Any]]:
    """Builds parameterized SQL WHERE clauses for `public.user_requests ur`."""
    clauses: list[str] = []
    params: dict[str, Any] = {}

    if assigned_user_id is not None:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM public.request_assignees req_a
                WHERE req_a.request_id = ur.id
                  AND req_a.user_id = :assigned_user_id
            )"""
        )
        params["assigned_user_id"] = assigned_user_id

    if operator_user_id is not None:
        clauses.append(
            """EXISTS (
                SELECT 1
                FROM public.request_hospitals rh
                INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
                WHERE rh.request_id = ur.id
                  AND uh.user_id = :operator_user_id
            )"""
        )
        params["operator_user_id"] = operator_user_id

    if status_filter in ("pending", "completed"):
        clauses.append("COALESCE(ur.status, 'pending') = :status_filter")
        params["status_filter"] = status_filter

    if scope_filter and scope_filter != "all":
        account_code = SCOPE_TO_ACCOUNT_CODE.get(scope_filter.lower())
        if account_code:
            clauses.append(
                """EXISTS (
                    SELECT 1 FROM public.request_accounts ra
                    JOIN public.account_types at ON at.id = ra.account_type_id
                    WHERE ra.request_id = ur.id
                      AND UPPER(COALESCE(ra.raw_value, '')) NOT IN ('', 'N', 'NO', 'FALSE', '0')
                      AND at.code = :account_code
                )"""
            )
            params["account_code"] = account_code

    if hospital_filter and hospital_filter != "all":
        clean_hosp = hospital_filter.strip()
        if clean_hosp:
            clauses.append(
                """EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND UPPER(h.code) = UPPER(:hospital_code)
                )"""
            )
            params["hospital_code"] = clean_hosp

    if search_query:
        params["search_term"] = f"%{search_query.strip()}%"
        clauses.append(
            """(
                ur.ref_no ILIKE :search_term OR
                COALESCE(ur.name_th, '') ILIKE :search_term OR
                COALESCE(ur.name_en, '') ILIKE :search_term OR
                COALESCE(ur.employee_id, '') ILIKE :search_term OR
                COALESCE(ur.department, '') ILIKE :search_term OR
                COALESCE(ur.division, '') ILIKE :search_term OR
                ur.req_type ILIKE :search_term OR
                COALESCE(ur.additional_info, '') ILIKE :search_term OR
                COALESCE(ur.submitter_name_th, '') ILIKE :search_term OR
                COALESCE(ur.submitter_name_en, '') ILIKE :search_term OR
                COALESCE(ur.submitter_employee_id, '') ILIKE :search_term OR
                EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND (h.name_th ILIKE :search_term OR h.code ILIKE :search_term)
                )
            )"""
        )

    return clauses, params


async def get_all_records(
    search_query: str | None = None,
    status_filter: str | None = None,
    scope_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Retrieves normalized request records formatted for backward compatibility + v2 metadata."""
    await ensure_db_initialized(dsn)
    clauses, params = _build_request_filter_clauses(
        search_query=search_query,
        status_filter=status_filter,
        scope_filter=scope_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
    )
    where_clause = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = text(
        f"""
        SELECT ur.*, su.username AS completed_by_username
        FROM public.user_requests ur
        LEFT JOIN public.system_users su ON su.id = ur.completed_by
        {where_clause}
        """
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = [
            normalize_row(r) for r in (await s.execute(sql, params)).mappings().all()
        ]
        return await _hydrate_requests(s, rows, include_history=False)

    if session is not None:
        results = await _run(session)
    else:
        async with get_session_context(dsn) as s:
            results = await _run(s)

    results.sort(key=lambda r: natural_sort_key(r.get("Ref No", "")))
    return results


async def get_paginated_records(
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
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    all_records = await get_all_records(
        search_query=search_query,
        status_filter=status_filter,
        scope_filter=scope_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
        dsn=dsn,
        session=session,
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


async def get_requests_summary(
    search_query: str | None = None,
    status_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    operator_user_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns aggregate counts and top 10 recent records (pending first, then newest)."""
    await ensure_db_initialized(dsn)
    clauses, params = _build_request_filter_clauses(
        search_query=search_query,
        status_filter=status_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
    )
    where_clause = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    daily_where = (
        f"{where_clause} AND ur.created_at IS NOT NULL"
        if where_clause
        else "WHERE ur.created_at IS NOT NULL"
    )

    async def _run(s: AsyncSession) -> dict[str, Any]:
        counts_row = dict(
            (
                await s.execute(
                    text(
                        f"""
                        SELECT
                            COUNT(*) AS total,
                            COUNT(*) FILTER (WHERE ur.status = 'completed') AS completed,
                            COUNT(*) FILTER (WHERE COALESCE(ur.status, 'pending') <> 'completed') AS pending,
                            COUNT(*) FILTER (
                                WHERE COALESCE(ur.status, 'pending') <> 'completed'
                                  AND ur.req_type = 'ขอ Username'
                            ) AS pending_username_count,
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
                        """
                    ),
                    params,
                )
            )
            .mappings()
            .first()
            or {}
        )

        recent_rows = [
            normalize_row(r)
            for r in (
                await s.execute(
                    text(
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
                        """
                    ),
                    params,
                )
            )
            .mappings()
            .all()
        ]
        recent_records = await _hydrate_requests(s, recent_rows, include_history=False)

        ent_row = dict(
            (
                await s.execute(
                    text(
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
                                  AND ur.req_type = 'ขอ Username'
                                  AND at.code = 'AD' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                            ) AS pending_ad,
                            COUNT(DISTINCT ra.request_id) FILTER (
                                WHERE COALESCE(ur.status, 'pending') <> 'completed'
                                  AND ur.req_type = 'ขอ Username'
                                  AND at.code = 'EMAIL' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                            ) AS pending_mailbox,
                            COUNT(DISTINCT ra.request_id) FILTER (
                                WHERE COALESCE(ur.status, 'pending') <> 'completed'
                                  AND ur.req_type = 'ขอ Username'
                                  AND at.code = 'INTERNET' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                            ) AS pending_internet,
                            COUNT(DISTINCT ra.request_id) FILTER (
                                WHERE COALESCE(ur.status, 'pending') <> 'completed'
                                  AND ur.req_type = 'ขอ Username'
                                  AND at.code = 'EXT_WEB_APP' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                            ) AS pending_webapp,
                            COUNT(DISTINCT ra.request_id) FILTER (
                                WHERE COALESCE(ur.status, 'pending') <> 'completed'
                                  AND ur.req_type = 'ขอ Username'
                                  AND at.code = 'VPN' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                            ) AS pending_vpn
                        FROM public.user_requests ur
                        LEFT JOIN public.request_accounts ra ON ra.request_id = ur.id
                        LEFT JOIN public.account_types at ON at.id = ra.account_type_id
                        {where_clause}
                        """
                    ),
                    params,
                )
            )
            .mappings()
            .first()
            or {}
        )

        daily_rows = list(
            reversed(
                (
                    await s.execute(
                        text(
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
                            """
                        ),
                        params,
                    )
                )
                .mappings()
                .all()
            )
        )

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
            "pending_username_count": int(
                counts_row.get("pending_username_count") or 0
            ),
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

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def is_user_assigned_to_request(
    ref_no: str,
    user_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Checks whether the given user_id is assigned to the request identified by id or ref_no."""
    await ensure_db_initialized(dsn)
    clean = (ref_no or "").strip()
    where_sql, param = (
        ("ur.id = :param", int(clean))
        if clean.isdigit()
        else ("ur.ref_no = :param", clean)
    )
    stmt = text(
        f"""
        SELECT 1
        FROM public.user_requests ur
        INNER JOIN public.request_assignees ra ON ra.request_id = ur.id
        WHERE {where_sql}
          AND ra.user_id = :user_id
        LIMIT 1
        """
    )

    async def _run(s: AsyncSession) -> bool:
        return (
            await s.execute(stmt, {"param": param, "user_id": user_id})
        ).first() is not None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def does_user_cover_request_hospital(
    ref_no: str,
    user_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Checks whether the given user_id is assigned to at least one hospital on the request."""
    await ensure_db_initialized(dsn)
    clean = (ref_no or "").strip()
    where_sql, param = (
        ("ur.id = :param", int(clean))
        if clean.isdigit()
        else ("ur.ref_no = :param", clean)
    )
    stmt = text(
        f"""
        SELECT 1
        FROM public.user_requests ur
        INNER JOIN public.request_hospitals rh ON rh.request_id = ur.id
        INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
        WHERE {where_sql}
          AND uh.user_id = :user_id
        LIMIT 1
        """
    )

    async def _run(s: AsyncSession) -> bool:
        return (
            await s.execute(stmt, {"param": param, "user_id": user_id})
        ).first() is not None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)
