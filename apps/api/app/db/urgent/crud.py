"""CRUD, status, access-check, and PDF metadata operations for urgent requests."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.config import get_settings
from ...form_parser import normalize_thai_text
from ..common import _clean_emp_id, _clean_text, _normalize_req_type
from ..engine import ensure_db_initialized, get_session_context, normalize_row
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


async def create_urgent_request(
    *,
    payload: dict[str, Any],
    created_by: int | None,
    pdf_meta: dict[str, Any] | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        urgent_code = await _generate_urgent_code(s)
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

        res = await s.execute(
            text(
                """
                INSERT INTO public.urgent_requests (
                    urgent_code, request_id, req_type, name_th, name_en, employee_id, employee_id_norm,
                    position, department_affil, division, department,
                    provisioned_username, provisioned_email, additional_info, status, match_status,
                    pdf_storage_key, pdf_original_name, pdf_size_bytes, pdf_sha256, pdf_uploaded_at,
                    created_by
                )
                VALUES (
                    :urgent_code, :request_id, :req_type, :name_th, :name_en, :emp_id, :emp_id_norm,
                    :position, :affil, :division, :department,
                    :provisioned_username, :provisioned_email, :additional_info, 'pending', 'unmatched',
                    :pdf_storage_key, :pdf_original_name, :pdf_size_bytes, :pdf_sha256, :pdf_uploaded_at,
                    :created_by
                )
                RETURNING id
                """
            ),
            {
                "urgent_code": urgent_code,
                "request_id": request_id_val,
                "req_type": req_type,
                "name_th": name_th,
                "name_en": name_en,
                "emp_id": emp_id,
                "emp_id_norm": emp_id_norm,
                "position": position,
                "affil": affil,
                "division": division,
                "department": department,
                "provisioned_username": provisioned_username,
                "provisioned_email": provisioned_email,
                "additional_info": additional_info,
                "pdf_storage_key": pdf_storage_key,
                "pdf_original_name": pdf_original_name,
                "pdf_size_bytes": pdf_size_bytes,
                "pdf_sha256": pdf_sha256,
                "pdf_uploaded_at": pdf_uploaded_at,
                "created_by": created_by,
            },
        )
        urgent_id = int(res.scalar_one())

        hospital_ids = payload.get("hospital_ids") or []
        await _sync_hospitals_in_tx(s, urgent_id, hospital_ids)
        await _sync_accounts_in_tx(s, urgent_id, payload.get("account_codes") or [])

        assignee_ids = payload.get("assignee_ids")
        if assignee_ids is not None:
            await _sync_assignees_in_tx(s, urgent_id, assignee_ids, source="manual")
        elif hospital_ids:
            auto_res = await s.execute(
                text(
                    """
                    SELECT DISTINCT uh.user_id
                    FROM public.user_hospitals uh
                    JOIN public.system_users u ON u.id = uh.user_id
                    WHERE uh.hospital_id = ANY(:hospital_ids)
                      AND u.role = 'operator'
                      AND u.is_active = TRUE
                    """
                ),
                {"hospital_ids": list(dict.fromkeys(int(h) for h in hospital_ids))},
            )
            auto_ids = [int(uid) for uid in auto_res.scalars().all()]
            if auto_ids:
                await _sync_assignees_in_tx(s, urgent_id, auto_ids, source="auto")

        if request_id_val:
            await _try_match_by_ref_no_in_tx(s, urgent_id, request_id_val)

        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        hydrated = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        hydrated["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return hydrated

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        item = await _run(s)
        await s.commit()
        return item


async def get_urgent_request_by_id(
    urgent_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        item = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def list_urgent_requests(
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
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    await ensure_db_initialized(dsn)

    conditions: list[str] = []
    params: dict[str, Any] = {}

    if search_query and search_query.strip():
        params["term"] = f"%{search_query.strip()}%"
        conditions.append(
            "(ur.urgent_code ILIKE :term OR COALESCE(ur.request_id, '') ILIKE :term "
            "OR COALESCE(ur.name_th, '') ILIKE :term "
            "OR COALESCE(ur.name_en, '') ILIKE :term OR COALESCE(ur.employee_id, '') ILIKE :term "
            "OR COALESCE(ur.provisioned_username, '') ILIKE :term "
            "OR COALESCE(ur.provisioned_email, '') ILIKE :term)"
        )

    if status_filter and status_filter != "all":
        conditions.append("ur.status = :status_filter")
        params["status_filter"] = status_filter

    if match_status_filter and match_status_filter != "all":
        conditions.append("ur.match_status = :match_status_filter")
        params["match_status_filter"] = match_status_filter

    if hospital_code and hospital_code.strip() and hospital_code != "all":
        conditions.append(
            """
            EXISTS (
                SELECT 1
                FROM public.urgent_request_hospitals urh
                JOIN public.hospitals h ON h.id = urh.hospital_id
                WHERE urh.urgent_request_id = ur.id
                  AND upper(h.code) = upper(:hospital_code)
            )
            """
        )
        params["hospital_code"] = hospital_code.strip()

    if assignee_user_id is not None:
        conditions.append(
            """
            EXISTS (
                SELECT 1
                FROM public.urgent_request_assignees ua
                WHERE ua.urgent_request_id = ur.id
                  AND ua.user_id = :assignee_user_id
            )
            """
        )
        params["assignee_user_id"] = int(assignee_user_id)

    if operator_user_id is not None:
        conditions.append(
            """
            (
                EXISTS (
                    SELECT 1
                    FROM public.urgent_request_hospitals urh
                    JOIN public.user_hospitals uh ON uh.hospital_id = urh.hospital_id
                    WHERE urh.urgent_request_id = ur.id
                      AND uh.user_id = :operator_user_id
                )
                OR EXISTS (
                    SELECT 1
                    FROM public.urgent_request_assignees ua
                    WHERE ua.urgent_request_id = ur.id
                      AND ua.user_id = :operator_user_id
                )
                OR ur.created_by = :operator_user_id
            )
            """
        )
        params["operator_user_id"] = int(operator_user_id)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    async def _run(s: AsyncSession) -> dict[str, Any]:
        total = int(
            (
                await s.execute(
                    text(
                        f"SELECT COUNT(*) AS total FROM public.urgent_requests ur {where_clause}"
                    ),
                    params,
                )
            ).scalar_one()
        )
        safe_limit = max(1, min(limit, 200))
        safe_page = max(1, page)
        total_pages = max(1, (total + safe_limit - 1) // safe_limit)
        offset = (safe_page - 1) * safe_limit

        list_params = {**params, "limit": safe_limit, "offset": offset}
        rows = [
            normalize_row(r)
            for r in (
                await s.execute(
                    text(
                        f"""
                        SELECT {_base_select_columns()}
                        FROM public.urgent_requests ur
                        {where_clause}
                        ORDER BY ur.created_at DESC, ur.id DESC
                        LIMIT :limit OFFSET :offset
                        """
                    ),
                    list_params,
                )
            )
            .mappings()
            .all()
        ]
        records = await _hydrate_urgent_rows(s, rows)
        return {
            "records": records,
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "total_pages": total_pages,
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def user_can_access_urgent_request(
    urgent_id: int,
    user_id: int,
    role: str,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    if role in ("admin", "audit"):
        return True
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT 1
        FROM public.urgent_requests ur
        WHERE ur.id = :urgent_id
          AND (
              ur.created_by = :user_id
              OR EXISTS (
                  SELECT 1
                  FROM public.urgent_request_hospitals urh
                  JOIN public.user_hospitals uh ON uh.hospital_id = urh.hospital_id
                  WHERE urh.urgent_request_id = ur.id
                    AND uh.user_id = :user_id
              )
              OR EXISTS (
                  SELECT 1
                  FROM public.urgent_request_assignees ua
                  WHERE ua.urgent_request_id = ur.id
                    AND ua.user_id = :user_id
              )
          )
        """
    )

    async def _run(s: AsyncSession) -> bool:
        return (
            await s.execute(stmt, {"urgent_id": urgent_id, "user_id": user_id})
        ).first() is not None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def update_urgent_request(
    urgent_id: int,
    payload: dict[str, Any],
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        exists = (
            await s.execute(
                text("SELECT id FROM public.urgent_requests WHERE id = :id"),
                {"id": urgent_id},
            )
        ).scalar_one_or_none()
        if exists is None:
            return None

        updates: list[str] = []
        params: dict[str, Any] = {"id": urgent_id}

        if "request_id" in payload:
            updates.append("request_id = :request_id")
            params["request_id"] = _clean_text(payload["request_id"])
        if "req_type" in payload and payload["req_type"] is not None:
            updates.append("req_type = :req_type")
            params["req_type"] = _normalize_req_type(payload["req_type"])
        if "name_th" in payload:
            updates.append("name_th = :name_th")
            params["name_th"] = _clean_text(
                normalize_thai_text(payload["name_th"] or "")
            )
        if "name_en" in payload:
            updates.append("name_en = :name_en")
            params["name_en"] = _clean_text(payload["name_en"])
        if "employee_id" in payload:
            emp_id = _clean_emp_id(payload["employee_id"])
            updates.append("employee_id = :employee_id")
            params["employee_id"] = emp_id
            updates.append("employee_id_norm = :employee_id_norm")
            params["employee_id_norm"] = normalize_employee_id(emp_id)
        if "position" in payload:
            updates.append("position = :position")
            params["position"] = _clean_text(
                normalize_thai_text(payload["position"] or "")
            )
        if "department_affil" in payload:
            updates.append("department_affil = :department_affil")
            params["department_affil"] = _clean_text(
                normalize_thai_text(payload["department_affil"] or "")
            )
        if "division" in payload:
            updates.append("division = :division")
            params["division"] = _clean_text(
                normalize_thai_text(payload["division"] or "")
            )
        if "department" in payload:
            updates.append("department = :department")
            params["department"] = _clean_text(
                normalize_thai_text(payload["department"] or "")
            )
        if "provisioned_username" in payload:
            updates.append("provisioned_username = :provisioned_username")
            params["provisioned_username"] = _clean_text(
                payload["provisioned_username"]
            )
        if "provisioned_email" in payload:
            updates.append("provisioned_email = :provisioned_email")
            params["provisioned_email"] = _clean_text(payload["provisioned_email"])
        if "additional_info" in payload:
            updates.append("additional_info = :additional_info")
            params["additional_info"] = _clean_text(
                normalize_thai_text(payload["additional_info"] or "")
            )

        if updates:
            await s.execute(
                text(
                    f"UPDATE public.urgent_requests SET {', '.join(updates)} WHERE id = :id"
                ),
                params,
            )

        if "hospital_ids" in payload and payload["hospital_ids"] is not None:
            await _sync_hospitals_in_tx(s, urgent_id, payload["hospital_ids"])
        if "account_codes" in payload and payload["account_codes"] is not None:
            await _sync_accounts_in_tx(s, urgent_id, payload["account_codes"])
        if "assignee_ids" in payload and payload["assignee_ids"] is not None:
            await _sync_assignees_in_tx(
                s, urgent_id, payload["assignee_ids"], source="manual"
            )

        if "request_id" in payload and _clean_text(payload["request_id"]):
            ms_status = (
                await s.execute(
                    text(
                        "SELECT match_status FROM public.urgent_requests WHERE id = :id"
                    ),
                    {"id": urgent_id},
                )
            ).scalar_one_or_none()
            if ms_status in ("unmatched", "needs_review"):
                await _try_match_by_ref_no_in_tx(s, urgent_id, payload["request_id"])

        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        item = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        item = await _run(s)
        await s.commit()
        return item


async def update_urgent_status(
    urgent_id: int,
    new_status: str,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    await ensure_db_initialized(dsn)
    settings = get_settings()

    async def _run(s: AsyncSession) -> tuple[dict[str, Any] | None, str | None]:
        existing = (
            (
                await s.execute(
                    text(
                        "SELECT status, password_ciphertext, password_expires_at FROM public.urgent_requests WHERE id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .first()
        )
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
            await s.execute(
                text(
                    """
                    UPDATE public.urgent_requests
                    SET status = :new_status,
                        completed_by = :actor_user_id,
                        completed_at = :now,
                        password_expires_at = CASE
                            WHEN password_ciphertext IS NOT NULL THEN :next_exp
                            ELSE password_expires_at
                        END
                    WHERE id = :id
                    """
                ),
                {
                    "new_status": new_status,
                    "actor_user_id": actor_user_id,
                    "now": now,
                    "next_exp": next_exp,
                    "id": urgent_id,
                },
            )
        else:
            await s.execute(
                text(
                    """
                    UPDATE public.urgent_requests
                    SET status = :new_status,
                        completed_by = NULL,
                        completed_at = NULL
                    WHERE id = :id
                    """
                ),
                {"new_status": new_status, "id": urgent_id},
            )

        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        item = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item, old_status

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        res = await _run(s)
        await s.commit()
        return res


async def set_urgent_pdf_metadata(
    urgent_id: int,
    *,
    storage_key: str,
    original_name: str,
    size_bytes: int,
    sha256: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> tuple[str | None, dict[str, Any] | None]:
    """Updates PDF metadata and returns (previous_storage_key, updated_record)."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> tuple[str | None, dict[str, Any] | None]:
        row = (
            (
                await s.execute(
                    text(
                        "SELECT pdf_storage_key FROM public.urgent_requests WHERE id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None, None
        old_key = row.get("pdf_storage_key")
        await s.execute(
            text(
                """
                UPDATE public.urgent_requests
                SET pdf_storage_key = :storage_key,
                    pdf_original_name = :original_name,
                    pdf_size_bytes = :size_bytes,
                    pdf_sha256 = :sha256,
                    pdf_uploaded_at = CURRENT_TIMESTAMP
                WHERE id = :id
                """
            ),
            {
                "storage_key": storage_key,
                "original_name": original_name,
                "size_bytes": size_bytes,
                "sha256": sha256,
                "id": urgent_id,
            },
        )
        updated = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        item = (await _hydrate_urgent_rows(s, [normalize_row(updated)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return old_key, item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        res = await _run(s)
        await s.commit()
        return res


async def get_urgent_pdf_metadata(
    urgent_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT pdf_storage_key, pdf_original_name, pdf_size_bytes, pdf_sha256
        FROM public.urgent_requests
        WHERE id = :id
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"id": urgent_id})).mappings().first()
        return dict(row) if row and row.get("pdf_storage_key") else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def delete_urgent_request(
    urgent_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Deletes an urgent request (cascading to child tables) and returns metadata for cleanup."""
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        DELETE FROM public.urgent_requests
        WHERE id = :id
        RETURNING id, urgent_code, pdf_storage_key
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"id": urgent_id})).mappings().first()
        return dict(row) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted
