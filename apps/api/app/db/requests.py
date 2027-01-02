"""Request writes, assignments, status transitions, and audit trails via SQLAlchemy 2.0 Async."""

from __future__ import annotations

import csv
import io
import json
import logging
import re
import uuid
from collections.abc import Iterator
from typing import Any

from sqlalchemy import delete, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..form_parser import normalize_thai_text
from .common import (
    ACCOUNT_TYPE_KEY_MAP,
    COLUMNS,
    _clean_emp_id,
    _clean_text,
    _normalize_req_type,
)
from .engine import ensure_db_initialized, get_session_context, normalize_row
from .hospitals import (
    _hospital_lookup_candidates,  # noqa: F401
    match_hospital_ids_for_record,
)
from .models.requests import RequestAssignee, RequestHospital
from .request_queries import _hydrate_requests
from .security import compute_citizen_id_hmac, decrypt_citizen_id, encrypt_citizen_id

logger = logging.getLogger(__name__)

# Server-side allowlist mapping API field names to DB columns in public.user_requests.
REQUESTER_FIELD_TO_COLUMN: dict[str, str] = {
    "name_th": "name_th",
    "name_en": "name_en",
    "employee_id": "employee_id",
    "citizen_id": "citizen_id",
    "position": "position",
    "department_affil": "department_affil",
    "division": "division",
    "department": "department",
}

CITIZEN_ID_LOCKED_COLUMNS: tuple[str, ...] = (
    "citizen_id",
    "citizen_id_hash",
    "citizen_id_last4",
)


async def _save_or_update_record_in_tx(
    session: AsyncSession, record: dict[str, Any]
) -> bool:
    """Inserts or updates a single request record using an existing AsyncSession transaction."""
    ref_no = (record.get("Ref No") or "").strip()
    if not ref_no:
        ref_no = f"AUTO-{uuid.uuid4().hex[:10].upper()}"

    req_type = _normalize_req_type(record.get("ประเภทการขอ"))
    name_th = _clean_text(normalize_thai_text(record.get("ชื่อผู้ขอ (ภาษาไทย)", "")))
    name_en = _clean_text(record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)"))
    emp_id = _clean_emp_id(record.get("รหัสพนักงานผู้ขอ"))
    raw_cid = record.get("เลขที่บัตรประชาชน")
    cid_digits = re.sub(r"\D", "", str(raw_cid or ""))
    citizen_id = (
        cid_digits if len(cid_digits) == 13 else _clean_text(str(raw_cid or ""))
    )
    if citizen_id and "•" in citizen_id:
        citizen_id = None
    encrypted_citizen_id = encrypt_citizen_id(citizen_id)
    cid_hash, cid_last4 = compute_citizen_id_hmac(raw_cid)
    position = _clean_text(normalize_thai_text(record.get("ตำแหน่ง", "")))
    affil = _clean_text(normalize_thai_text(record.get("สังกัด", "")))
    division = _clean_text(normalize_thai_text(record.get("ฝ่าย", "")))
    department = _clean_text(normalize_thai_text(record.get("แผนก", "")))
    add_info = _clean_text(normalize_thai_text(record.get("ข้อมูลเพิ่มเติม", "")))
    submitter_name_th = _clean_text(
        normalize_thai_text(record.get("ชื่อผู้เขียน (ภาษาไทย)", ""))
    )
    submitter_name_en = _clean_text(record.get("ชื่อผู้เขียน (ภาษาอังกฤษ)", ""))
    submitter_employee_id = _clean_text(record.get("รหัสพนักงานผู้เขียน", ""))
    proxy_parse_warning = _clean_text(
        normalize_thai_text(record.get("proxy_parse_warning", ""))
    )

    raw_hospital = record.get("โรงพยาบาล") or record.get("hospital") or ""
    hosp_labels = [
        lbl.strip()
        for lbl in str(normalize_thai_text(raw_hospital)).split(",")
        if _clean_text(lbl) is not None
    ]

    res = await session.execute(
        text(
            """
            INSERT INTO public.user_requests (
                ref_no, req_type, name_th, name_en, employee_id,
                citizen_id, citizen_id_hash, citizen_id_last4, position,
                department_affil, division, department, additional_info,
                submitter_name_th, submitter_name_en, submitter_employee_id,
                proxy_parse_warning
            )
            VALUES (
                :ref_no, :req_type, :name_th, :name_en, :emp_id,
                :citizen_id, :cid_hash, :cid_last4, :position,
                :affil, :division, :department, :add_info,
                :submitter_name_th, :submitter_name_en, :submitter_employee_id,
                :proxy_parse_warning
            )
            ON CONFLICT (ref_no) DO UPDATE SET
                req_type = EXCLUDED.req_type,
                name_th = CASE
                    WHEN 'name_th' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.name_th
                    ELSE COALESCE(EXCLUDED.name_th, public.user_requests.name_th)
                END,
                name_en = CASE
                    WHEN 'name_en' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.name_en
                    ELSE COALESCE(EXCLUDED.name_en, public.user_requests.name_en)
                END,
                employee_id = CASE
                    WHEN 'employee_id' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.employee_id
                    ELSE COALESCE(EXCLUDED.employee_id, public.user_requests.employee_id)
                END,
                citizen_id = CASE
                    WHEN 'citizen_id' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.citizen_id
                    ELSE COALESCE(EXCLUDED.citizen_id, public.user_requests.citizen_id)
                END,
                citizen_id_hash = CASE
                    WHEN 'citizen_id_hash' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.citizen_id_hash
                    ELSE COALESCE(EXCLUDED.citizen_id_hash, public.user_requests.citizen_id_hash)
                END,
                citizen_id_last4 = CASE
                    WHEN 'citizen_id_last4' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.citizen_id_last4
                    ELSE COALESCE(EXCLUDED.citizen_id_last4, public.user_requests.citizen_id_last4)
                END,
                position = CASE
                    WHEN 'position' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.position
                    ELSE COALESCE(EXCLUDED.position, public.user_requests.position)
                END,
                department_affil = CASE
                    WHEN 'department_affil' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.department_affil
                    ELSE COALESCE(EXCLUDED.department_affil, public.user_requests.department_affil)
                END,
                division = CASE
                    WHEN 'division' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.division
                    ELSE COALESCE(EXCLUDED.division, public.user_requests.division)
                END,
                department = CASE
                    WHEN 'department' = ANY(public.user_requests.manually_edited_fields)
                    THEN public.user_requests.department
                    ELSE COALESCE(EXCLUDED.department, public.user_requests.department)
                END,
                additional_info = COALESCE(EXCLUDED.additional_info, public.user_requests.additional_info),
                submitter_name_th = COALESCE(EXCLUDED.submitter_name_th, public.user_requests.submitter_name_th),
                submitter_name_en = COALESCE(EXCLUDED.submitter_name_en, public.user_requests.submitter_name_en),
                submitter_employee_id = COALESCE(EXCLUDED.submitter_employee_id, public.user_requests.submitter_employee_id),
                proxy_parse_warning = COALESCE(EXCLUDED.proxy_parse_warning, public.user_requests.proxy_parse_warning)
            RETURNING id
            """
        ),
        {
            "ref_no": ref_no,
            "req_type": req_type,
            "name_th": name_th,
            "name_en": name_en,
            "emp_id": emp_id,
            "citizen_id": encrypted_citizen_id,
            "cid_hash": cid_hash,
            "cid_last4": cid_last4,
            "position": position,
            "affil": affil,
            "division": division,
            "department": department,
            "add_info": add_info,
            "submitter_name_th": submitter_name_th,
            "submitter_name_en": submitter_name_en,
            "submitter_employee_id": submitter_employee_id,
            "proxy_parse_warning": proxy_parse_warning,
        },
    )
    request_id = int(res.scalar_one())

    # Sync M:N hospitals (never auto-create unknown hospital sites)
    await session.execute(
        delete(RequestHospital).where(RequestHospital.request_id == request_id)
    )
    matched_hospitals, unmatched_labels = await match_hospital_ids_for_record(
        session, hosp_labels, ref_no=ref_no
    )
    if unmatched_labels:
        logger.warning(
            "Skipping unmatched hospital label(s) for ref_no=%s: %s",
            ref_no,
            unmatched_labels,
        )
    if matched_hospitals:
        stmt = (
            pg_insert(RequestHospital)
            .values(
                [
                    {
                        "request_id": request_id,
                        "hospital_id": hospital_id,
                        "raw_label": raw_label,
                    }
                    for hospital_id, raw_label in matched_hospitals
                ]
            )
            .on_conflict_do_nothing(index_elements=["request_id", "hospital_id"])
        )
        await session.execute(stmt)

    # Sync M:N requested accounts
    await session.execute(
        text("DELETE FROM public.request_accounts WHERE request_id = :request_id"),
        {"request_id": request_id},
    )
    account_params = [
        {"request_id": request_id, "raw_val": raw_val, "code": code}
        for code, form_key in ACCOUNT_TYPE_KEY_MAP.items()
        if (raw_val := _clean_text(record.get(form_key)))
    ]
    if account_params:
        await session.execute(
            text(
                """
                INSERT INTO public.request_accounts (request_id, account_type_id, raw_value)
                SELECT :request_id, id, :raw_val
                FROM public.account_types
                WHERE code = :code
                ON CONFLICT (request_id, account_type_id)
                DO UPDATE SET raw_value = EXCLUDED.raw_value
                """
            ),
            account_params,
        )

    await _auto_assign_request_in_tx(session, request_id)
    return True


async def save_or_update_record(
    record: dict[str, Any],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Inserts or updates a request record in normalized PostgreSQL tables."""
    if session is not None:
        return await _save_or_update_record_in_tx(session, record)
    async with get_session_context(dsn) as s:
        saved = await _save_or_update_record_in_tx(s, record)
        await s.commit()
        return saved


async def _auto_assign_request_in_tx(session: AsyncSession, request_id: int) -> int:
    """Synchronizes 'auto' assignees for a request based on its hospitals and user_hospitals."""
    res = await session.execute(
        text(
            """
            SELECT DISTINCT uh.user_id
            FROM public.request_hospitals rh
            INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
            INNER JOIN public.system_users su ON su.id = uh.user_id
            WHERE rh.request_id = :request_id
              AND su.is_active = TRUE
            """
        ),
        {"request_id": request_id},
    )
    target_user_ids = [int(uid) for uid in res.scalars().all()]

    if target_user_ids:
        await session.execute(
            text(
                """
                DELETE FROM public.request_assignees
                WHERE request_id = :request_id
                  AND assignment_source = 'auto'
                  AND NOT (user_id = ANY(:target_user_ids))
                """
            ),
            {"request_id": request_id, "target_user_ids": target_user_ids},
        )
        stmt = (
            pg_insert(RequestAssignee)
            .values(
                [
                    {
                        "request_id": request_id,
                        "user_id": uid,
                        "assignment_source": "auto",
                    }
                    for uid in target_user_ids
                ]
            )
            .on_conflict_do_nothing(index_elements=["request_id", "user_id"])
        )
        await session.execute(stmt)
    else:
        await session.execute(
            text(
                """
                DELETE FROM public.request_assignees
                WHERE request_id = :request_id
                  AND assignment_source = 'auto'
                """
            ),
            {"request_id": request_id},
        )
    return len(target_user_ids)


async def backfill_unassigned_requests(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Auto-assigns existing requests that currently have no assignees."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> int:
        res = await s.execute(
            text(
                """
                SELECT ur.id
                FROM public.user_requests ur
                WHERE NOT EXISTS (
                    SELECT 1 FROM public.request_assignees ra WHERE ra.request_id = ur.id
                )
                """
            )
        )
        unassigned_ids = [int(rid) for rid in res.scalars().all()]
        assigned_count = 0
        for req_id in unassigned_ids:
            if await _auto_assign_request_in_tx(s, req_id) > 0:
                assigned_count += 1
        return assigned_count

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        count = await _run(s)
        await s.commit()
        return count


async def save_or_update_batch(
    records: list[dict[str, Any]],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Saves multiple records atomically in a single DB transaction."""
    await ensure_db_initialized(dsn)
    if not records:
        return 0

    async def _run(s: AsyncSession) -> int:
        count = 0
        for r in records:
            if await _save_or_update_record_in_tx(s, r):
                count += 1
        return count

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        count = await _run(s)
        await s.commit()
        return count


def _request_lookup_clause(identifier: str, alias: str = "") -> tuple[str, Any]:
    """Resolves a request identifier to a parameterized SQL predicate (numeric id or ref_no)."""
    clean = (identifier or "").strip()
    prefix = f"{alias}." if alias else ""
    if clean.isdigit():
        return f"{prefix}id = :lookup_param", int(clean)
    return f"{prefix}ref_no = :lookup_param", clean


async def delete_record_by_ref_no(
    ref_no: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Deletes a single request record by ID or Ref No (cascades child tables)."""
    await ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)
    stmt = text(f"DELETE FROM public.user_requests WHERE {where_sql}")

    if session is not None:
        res = await session.execute(stmt, {"lookup_param": param})
        return int(res.rowcount or 0) > 0
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt, {"lookup_param": param})
        await s.commit()
        return int(res.rowcount or 0) > 0


async def toggle_request_status(
    ref_no: str,
    dsn: str | None = None,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
    session: AsyncSession | None = None,
) -> str:
    """Toggles request status between 'pending' and 'completed' and records closer audit."""
    detail = await toggle_request_status_detail(
        ref_no=ref_no,
        actor_user_id=actor_user_id,
        actor_username=actor_username,
        dsn=dsn,
        session=session,
    )
    return detail["status"]


async def toggle_request_status_detail(
    ref_no: str,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Toggles status and returns full closure metadata."""
    await ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        row = (
            (
                await s.execute(
                    text(f"SELECT status FROM public.user_requests WHERE {where_sql}"),
                    {"lookup_param": param},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return {
                "status": "pending",
                "completed_by": None,
                "completed_by_username": None,
                "completed_at": None,
            }

        current_status = row["status"] or "pending"
        new_status = "completed" if current_status == "pending" else "pending"

        # Expose acting user to request_status_history DB trigger
        await s.execute(
            text("SELECT set_config('app.current_user_id', :uid, TRUE)"),
            {"uid": str(actor_user_id) if actor_user_id is not None else ""},
        )
        await s.execute(
            text("SELECT set_config('app.current_username', :uname, TRUE)"),
            {"uname": actor_username or ""},
        )

        if new_status == "completed":
            updated_row = (
                (
                    await s.execute(
                        text(
                            f"""
                        UPDATE public.user_requests
                        SET status = 'completed',
                            completed_by = :actor_user_id,
                            completed_at = CURRENT_TIMESTAMP
                        WHERE {where_sql}
                        RETURNING status, completed_by, completed_at
                        """
                        ),
                        {"actor_user_id": actor_user_id, "lookup_param": param},
                    )
                )
                .mappings()
                .one()
            )
        else:
            updated_row = (
                (
                    await s.execute(
                        text(
                            f"""
                        UPDATE public.user_requests
                        SET status = 'pending',
                            completed_by = NULL,
                            completed_at = NULL
                        WHERE {where_sql}
                        RETURNING status, completed_by, completed_at
                        """
                        ),
                        {"lookup_param": param},
                    )
                )
                .mappings()
                .one()
            )

        updated = normalize_row(updated_row)
        return {
            "status": updated["status"],
            "completed_by": updated["completed_by"],
            "completed_by_username": actor_username
            if updated["status"] == "completed"
            else None,
            "completed_at": updated["completed_at"],
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        detail = await _run(s)
        await s.commit()
        return detail


async def clear_all_records(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> None:
    """Clears all records in user_requests and cascaded child tables."""
    await ensure_db_initialized(dsn)
    stmt = text("TRUNCATE TABLE public.user_requests RESTART IDENTITY CASCADE")
    if session is not None:
        await session.execute(stmt)
        return
    async with get_session_context(dsn) as s:
        await s.execute(stmt)
        await s.commit()


_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_csv_cell(value: Any) -> str:
    """Neutralizes spreadsheet formula injection in exported CSV cells."""
    text_val = "" if value is None else str(value)
    if text_val.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{text_val}"
    return text_val


def export_records_to_csv_string(records: list[dict[str, Any]]) -> str:
    """Exports records to CSV string (excluding citizen ID digits for PDPA safety)."""
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL)
    writer.writeheader()
    for r in records:
        filtered = {col: _sanitize_csv_cell(r.get(col, "")) for col in COLUMNS}
        writer.writerow(filtered)
    return output.getvalue()


def iter_records_csv_chunks(
    records: list[dict[str, Any]], chunk_size: int = 200
) -> Iterator[bytes]:
    """Streams UTF-8 BOM CSV bytes in chunks to avoid holding full export strings in memory."""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL)
    writer.writeheader()
    yield ("\ufeff" + buf.getvalue()).encode("utf-8")
    buf.seek(0)
    buf.truncate(0)

    for idx, r in enumerate(records, start=1):
        filtered = {col: _sanitize_csv_cell(r.get(col, "")) for col in COLUMNS}
        writer.writerow(filtered)
        if idx % chunk_size == 0:
            yield buf.getvalue().encode("utf-8")
            buf.seek(0)
            buf.truncate(0)

    remaining = buf.getvalue()
    if remaining:
        yield remaining.encode("utf-8")


async def update_requester_fields(
    ref_no: str,
    updates: dict[str, Any],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> tuple[dict[str, Any] | None, dict[str, dict[str, str | None]]]:
    """Updates allowlisted requester fields, locks only actually changed columns."""
    await ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)

    async def _run(
        s: AsyncSession,
    ) -> tuple[dict[str, Any] | None, dict[str, dict[str, str | None]]]:
        row = (
            (
                await s.execute(
                    text(
                        f"""
                    SELECT *
                    FROM public.user_requests
                    WHERE {where_sql}
                    FOR UPDATE
                    """
                    ),
                    {"lookup_param": param},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None, {}

        row_dict = dict(row)
        set_clauses: list[str] = []
        set_params: dict[str, Any] = {"row_id": row_dict["id"]}
        locked_to_add: list[str] = []
        audit_changes: dict[str, dict[str, str | None]] = {}

        for field_name, raw_value in updates.items():
            column = REQUESTER_FIELD_TO_COLUMN.get(field_name)
            if not column:
                continue

            if column == "citizen_id":
                current_plain = (
                    decrypt_citizen_id(row_dict.get("citizen_id")) or ""
                ).strip()
                current_last4 = row_dict.get("citizen_id_last4")
                cleaned_raw = "" if raw_value is None else str(raw_value).strip()
                new_digits = re.sub(r"\D", "", cleaned_raw)
                new_plain = new_digits if new_digits else None
                if (new_plain or "") == current_plain:
                    continue

                new_encrypted = encrypt_citizen_id(new_plain)
                new_hash, new_last4 = compute_citizen_id_hmac(new_plain)
                set_clauses.extend(
                    [
                        "citizen_id = :citizen_id",
                        "citizen_id_hash = :citizen_id_hash",
                        "citizen_id_last4 = :citizen_id_last4",
                    ]
                )
                set_params["citizen_id"] = new_encrypted
                set_params["citizen_id_hash"] = new_hash
                set_params["citizen_id_last4"] = new_last4
                locked_to_add.extend(CITIZEN_ID_LOCKED_COLUMNS)
                audit_changes["citizen_id"] = {
                    "old": current_last4,
                    "new": new_last4,
                }
            elif column == "employee_id":
                current_val = row_dict.get(column) or ""
                new_val = _clean_emp_id(raw_value)
                if (new_val or "") == current_val:
                    continue
                set_clauses.append(f"{column} = :{column}")
                set_params[column] = new_val
                locked_to_add.append(column)
                audit_changes[field_name] = {
                    "old": current_val or None,
                    "new": new_val,
                }
            else:
                current_val = row_dict.get(column) or ""
                text_in = "" if raw_value is None else str(raw_value)
                new_val = _clean_text(normalize_thai_text(text_in))
                if (new_val or "") == current_val:
                    continue
                set_clauses.append(f"{column} = :{column}")
                set_params[column] = new_val
                locked_to_add.append(column)
                audit_changes[field_name] = {
                    "old": current_val or None,
                    "new": new_val,
                }

        if set_clauses:
            existing_locked = list(row_dict.get("manually_edited_fields") or [])
            merged_locked = list(dict.fromkeys(existing_locked + locked_to_add))
            set_clauses.append("manually_edited_fields = :manually_edited_fields")
            set_params["manually_edited_fields"] = merged_locked
            await s.execute(
                text(
                    f"""
                    UPDATE public.user_requests
                    SET {", ".join(set_clauses)}
                    WHERE id = :row_id
                    """
                ),
                set_params,
            )

        updated_row = (
            (
                await s.execute(
                    text(
                        """
                    SELECT ur.*, su.username AS completed_by_username
                    FROM public.user_requests ur
                    LEFT JOIN public.system_users su ON su.id = ur.completed_by
                    WHERE ur.id = :row_id
                    """
                    ),
                    {"row_id": row_dict["id"]},
                )
            )
            .mappings()
            .first()
        )
        if not updated_row:
            return None, audit_changes
        hydrated = await _hydrate_requests(
            s, [normalize_row(updated_row)], include_history=True
        )
        return hydrated[0], audit_changes

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        res = await _run(s)
        await s.commit()
        return res


async def get_record_by_ref_no(
    ref_no: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Retrieves a single normalized request record by ID or Ref No, including status_history."""
    await ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no, alias="ur")
    stmt = text(
        f"""
        SELECT ur.*, su.username AS completed_by_username
        FROM public.user_requests ur
        LEFT JOIN public.system_users su ON su.id = ur.completed_by
        WHERE {where_sql}
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"lookup_param": param})).mappings().first()
        if not row:
            return None
        hydrated = await _hydrate_requests(
            s, [normalize_row(row)], include_history=True
        )
        return hydrated[0]

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_existing_request_statuses_by_ref_nos(
    ref_nos: list[str],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, str]:
    """Batch-fetches {ref_no: status} for the given ref_nos in a single query."""
    clean_refs = list(
        dict.fromkeys(r.strip() for r in ref_nos if isinstance(r, str) and r.strip())
    )
    if not clean_refs:
        return {}
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT ref_no, status
        FROM public.user_requests
        WHERE ref_no = ANY(:ref_nos)
        """
    )

    async def _run(s: AsyncSession) -> dict[str, str]:
        rows = (await s.execute(stmt, {"ref_nos": clean_refs})).mappings().all()
        return {row["ref_no"]: str(row["status"] or "pending") for row in rows}

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_open_requests(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Returns all open (pending) requests with id, ref_no, and status."""
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT id, ref_no, status
        FROM public.user_requests
        WHERE status = 'pending'
        ORDER BY id ASC
        """
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        return [dict(r) for r in (await s.execute(stmt)).mappings().all()]

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def mark_requests_auto_closed(
    request_ids: list[int],
    reason: str = "ปิดเคสอัตโนมัติ",
    note: str = "ปิดเคสอัตโนมัติ",
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Marks pending requests as completed with auto_closed=TRUE and logs status history."""
    clean_ids = list(dict.fromkeys(int(rid) for rid in request_ids))
    if not clean_ids:
        return 0
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> int:
        await s.execute(text("SELECT set_config('app.current_user_id', '', TRUE)"))
        await s.execute(
            text("SELECT set_config('app.current_username', 'system:auto_close', TRUE)")
        )
        res = await s.execute(
            text(
                """
                UPDATE public.user_requests
                SET status = 'completed',
                    completed_by = NULL,
                    completed_at = CURRENT_TIMESTAMP,
                    auto_closed = TRUE,
                    auto_closed_at = CURRENT_TIMESTAMP,
                    auto_closed_reason = :reason
                WHERE id = ANY(:clean_ids)
                  AND status = 'pending'
                RETURNING id
                """
            ),
            {"reason": reason, "clean_ids": clean_ids},
        )
        updated_ids = [int(uid) for uid in res.scalars().all()]
        if updated_ids and note:
            await s.execute(
                text(
                    """
                    UPDATE public.request_status_history
                    SET note = :note
                    WHERE request_id = ANY(:updated_ids)
                      AND to_status = 'completed'
                      AND changed_by_username = 'system:auto_close'
                      AND note IS NULL
                    """
                ),
                {"note": note, "updated_ids": updated_ids},
            )
        return len(updated_ids)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        count = await _run(s)
        await s.commit()
        return count


async def save_request_audit_trails(
    ref_no: str,
    trails: list[dict[str, Any]],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Replaces and saves portal Audit Trail rows for a given request ref_no."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref or not trails:
        return 0

    async def _run(s: AsyncSession) -> int:
        req_id = (
            await s.execute(
                text(
                    "SELECT id FROM public.user_requests WHERE ref_no = :ref_no LIMIT 1"
                ),
                {"ref_no": clean_ref},
            )
        ).scalar_one_or_none()
        if req_id is None:
            return 0
        request_id = int(req_id)

        await s.execute(
            text(
                "DELETE FROM public.request_audit_trails WHERE request_id = :request_id"
            ),
            {"request_id": request_id},
        )

        rows_to_insert: list[dict[str, Any]] = []
        for idx, item in enumerate(trails, start=1):
            raw_json = item.get("raw_data", "")
            if not isinstance(raw_json, str):
                raw_json = json.dumps(raw_json, ensure_ascii=False)
            rows_to_insert.append(
                {
                    "request_id": request_id,
                    "ref_no": clean_ref,
                    "seq": int(item.get("seq") or idx),
                    "action_by": _clean_text(item.get("action_by", "")) or "",
                    "action": _clean_text(item.get("action", "")) or "",
                    "status": _clean_text(item.get("status", "")) or "",
                    "comment": _clean_text(item.get("comment", "")) or "",
                    "action_at": _clean_text(item.get("action_at", "")) or "",
                    "raw_data": _clean_text(raw_json) or "",
                }
            )

        await s.execute(
            text(
                """
                INSERT INTO public.request_audit_trails (
                    request_id, ref_no, seq, action_by, action,
                    status, comment, action_at, raw_data
                )
                VALUES (
                    :request_id, :ref_no, :seq, :action_by, :action,
                    :status, :comment, :action_at, :raw_data
                )
                """
            ),
            rows_to_insert,
        )
        return len(rows_to_insert)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        count = await _run(s)
        await s.commit()
        return count


async def get_request_audit_trails(
    ref_no: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Fetches portal Audit Trail rows for a request (by ID or Ref No) ordered by seq ASC."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref:
        return []

    where_sql, param = (
        ("request_id = :param", int(clean_ref))
        if clean_ref.isdigit()
        else ("ref_no = :param", clean_ref)
    )
    stmt = text(
        f"""
        SELECT id, request_id, ref_no, seq, action_by, action,
               status, comment, action_at, raw_data, synced_at
        FROM public.request_audit_trails
        WHERE {where_sql}
        ORDER BY seq ASC, id ASC
        """
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = (await s.execute(stmt, {"param": param})).mappings().all()
        results: list[dict[str, Any]] = []
        for r in rows:
            d = normalize_row(r)
            if d.get("synced_at") is not None:
                d["synced_at"] = str(d["synced_at"])
            results.append(d)
        return results

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)
