"""Request writes, assignments, status transitions, and audit trails."""

import csv
import io
import json
import logging
import re
import uuid
from collections.abc import Iterator
from typing import Any

import psycopg

from ..form_parser import normalize_thai_text
from .common import (
    ACCOUNT_TYPE_KEY_MAP,
    COLUMNS,
    _clean_emp_id,
    _clean_text,
    _normalize_req_type,
)
from .connection import ensure_db_initialized, get_db_connection
from .hospitals import (
    _hospital_lookup_candidates,  # noqa: F401
    match_hospital_ids_for_record,
)
from .request_queries import _hydrate_requests
from .security import compute_citizen_id_hmac, encrypt_citizen_id

logger = logging.getLogger(__name__)

# Server-side allowlist mapping API field names to DB columns in public.user_requests.
# Column names interpolated into SQL must always come from this constant mapping.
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


def _save_or_update_record_in_tx(
    cursor: psycopg.Cursor[Any], record: dict[str, Any]
) -> bool:
    """Inserts or updates a single request record using an existing transaction cursor."""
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

    cursor.execute(
        """
        INSERT INTO public.user_requests (
            ref_no, req_type, name_th, name_en, employee_id,
            citizen_id, citizen_id_hash, citizen_id_last4, position,
            department_affil, division, department, additional_info,
            submitter_name_th, submitter_name_en, submitter_employee_id,
            proxy_parse_warning
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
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
        """,
        (
            ref_no,
            req_type,
            name_th,
            name_en,
            emp_id,
            encrypted_citizen_id,
            cid_hash,
            cid_last4,
            position,
            affil,
            division,
            department,
            add_info,
            submitter_name_th,
            submitter_name_en,
            submitter_employee_id,
            proxy_parse_warning,
        ),
    )
    req_row = cursor.fetchone()
    request_id = req_row["id"]

    # Sync M:N hospitals (never auto-create unknown hospital sites)
    cursor.execute(
        "DELETE FROM public.request_hospitals WHERE request_id = %s", (request_id,)
    )
    matched_hospitals, unmatched_labels = match_hospital_ids_for_record(
        cursor, hosp_labels, ref_no=ref_no
    )
    if unmatched_labels:
        logger.warning(
            "Skipping unmatched hospital label(s) for ref_no=%s: %s",
            ref_no,
            unmatched_labels,
        )
    if matched_hospitals:
        cursor.executemany(
            """
            INSERT INTO public.request_hospitals (request_id, hospital_id, raw_label)
            VALUES (%s, %s, %s)
            ON CONFLICT (request_id, hospital_id) DO NOTHING
            """,
            [
                (request_id, hospital_id, raw_label)
                for hospital_id, raw_label in matched_hospitals
            ],
        )

    # Sync M:N requested accounts
    cursor.execute(
        "DELETE FROM public.request_accounts WHERE request_id = %s", (request_id,)
    )
    account_params = [
        (request_id, raw_val, code)
        for code, form_key in ACCOUNT_TYPE_KEY_MAP.items()
        if (raw_val := _clean_text(record.get(form_key)))
    ]
    if account_params:
        cursor.executemany(
            """
            INSERT INTO public.request_accounts (request_id, account_type_id, raw_value)
            SELECT %s, id, %s
            FROM public.account_types
            WHERE code = %s
            ON CONFLICT (request_id, account_type_id)
            DO UPDATE SET raw_value = EXCLUDED.raw_value
            """,
            account_params,
        )

    # Auto-assign responsible operators based on request hospitals
    _auto_assign_request_in_tx(cursor, request_id)
    return True


def save_or_update_record(record: dict[str, Any], dsn: str | None = None) -> bool:
    """
    Inserts or updates a request record in normalized PostgreSQL 18 tables:
    user_requests, request_hospitals (M:N), and request_accounts (M:N).
    Encrypts citizen_id and hashes citizen_id with SECRET_KEY-derived keys (PDPA compliant).
    """
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        saved = _save_or_update_record_in_tx(cursor, record)
        conn.commit()
        return saved
    finally:
        conn.close()


def _auto_assign_request_in_tx(cursor: psycopg.Cursor[Any], request_id: int) -> int:
    """
    Synchronizes 'auto' assignees for a request based on its hospitals and user_hospitals.
    Preserves any 'manual' assignments. Returns the number of currently assigned auto rows.
    """
    cursor.execute(
        """
        SELECT DISTINCT uh.user_id
        FROM public.request_hospitals rh
        INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
        INNER JOIN public.system_users su ON su.id = uh.user_id
        WHERE rh.request_id = %s
          AND su.is_active = TRUE
        """,
        (request_id,),
    )
    target_user_ids = [row["user_id"] for row in cursor.fetchall()]

    if target_user_ids:
        cursor.execute(
            """
            DELETE FROM public.request_assignees
            WHERE request_id = %s
              AND assignment_source = 'auto'
              AND NOT (user_id = ANY(%s))
            """,
            (request_id, target_user_ids),
        )
        cursor.executemany(
            """
            INSERT INTO public.request_assignees (request_id, user_id, assignment_source)
            VALUES (%s, %s, 'auto')
            ON CONFLICT (request_id, user_id) DO NOTHING
            """,
            [(request_id, uid) for uid in target_user_ids],
        )
    else:
        cursor.execute(
            """
            DELETE FROM public.request_assignees
            WHERE request_id = %s
              AND assignment_source = 'auto'
            """,
            (request_id,),
        )
    return len(target_user_ids)


def backfill_unassigned_requests(dsn: str | None = None) -> int:
    """
    Auto-assigns existing requests that currently have no assignees based on user_hospitals.
    Returns the number of requests that received at least one assignee.
    """
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ur.id
            FROM public.user_requests ur
            WHERE NOT EXISTS (
                SELECT 1 FROM public.request_assignees ra WHERE ra.request_id = ur.id
            )
            """
        )
        unassigned_ids = [row["id"] for row in cursor.fetchall()]
        assigned_count = 0
        for req_id in unassigned_ids:
            if _auto_assign_request_in_tx(cursor, req_id) > 0:
                assigned_count += 1
        conn.commit()
        return assigned_count
    finally:
        conn.close()


def save_or_update_batch(records: list[dict[str, Any]], dsn: str | None = None) -> int:
    """Saves multiple records atomically in a single DB connection & transaction."""
    ensure_db_initialized(dsn)
    if not records:
        return 0
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        count = 0
        for r in records:
            if _save_or_update_record_in_tx(cursor, r):
                count += 1
        conn.commit()
        return count
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _request_lookup_clause(identifier: str, alias: str = "") -> tuple[str, Any]:
    """Resolves a request identifier to a parameterized SQL predicate (numeric id or ref_no)."""
    clean = (identifier or "").strip()
    prefix = f"{alias}." if alias else ""
    if clean.isdigit():
        return f"{prefix}id = %s", int(clean)
    return f"{prefix}ref_no = %s", clean


def delete_record_by_ref_no(ref_no: str, dsn: str | None = None) -> bool:
    """Deletes a single request record by ID or Ref No (cascades child tables)."""
    ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM public.user_requests WHERE {where_sql}", (param,))
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def toggle_request_status(
    ref_no: str,
    dsn: str | None = None,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
) -> str:
    """Toggles request status between 'pending' and 'completed' and records closer audit."""
    detail = toggle_request_status_detail(
        ref_no=ref_no,
        actor_user_id=actor_user_id,
        actor_username=actor_username,
        dsn=dsn,
    )
    return detail["status"]


def toggle_request_status_detail(
    ref_no: str,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Toggles status and returns full closure metadata."""
    ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT status FROM public.user_requests WHERE {where_sql}", (param,)
        )
        row = cursor.fetchone()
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
        cursor.execute(
            "SELECT set_config('app.current_user_id', %s, TRUE)",
            (str(actor_user_id) if actor_user_id is not None else "",),
        )
        cursor.execute(
            "SELECT set_config('app.current_username', %s, TRUE)",
            (actor_username or "",),
        )

        if new_status == "completed":
            cursor.execute(
                f"""
                UPDATE public.user_requests
                SET status = 'completed',
                    completed_by = %s,
                    completed_at = CURRENT_TIMESTAMP
                WHERE {where_sql}
                RETURNING status, completed_by, completed_at
                """,
                (actor_user_id, param),
            )
        else:
            cursor.execute(
                f"""
                UPDATE public.user_requests
                SET status = 'pending',
                    completed_by = NULL,
                    completed_at = NULL
                WHERE {where_sql}
                RETURNING status, completed_by, completed_at
                """,
                (param,),
            )

        updated = cursor.fetchone()
        conn.commit()
        return {
            "status": updated["status"],
            "completed_by": updated["completed_by"],
            "completed_by_username": actor_username
            if updated["status"] == "completed"
            else None,
            "completed_at": updated["completed_at"],
        }
    finally:
        conn.close()


def clear_all_records(dsn: str | None = None) -> None:
    """Clears all records in user_requests and cascaded child tables."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("TRUNCATE TABLE public.user_requests RESTART IDENTITY CASCADE")
        conn.commit()
    finally:
        conn.close()


_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_csv_cell(value: Any) -> str:
    """Neutralizes spreadsheet formula injection in exported CSV cells."""
    text = "" if value is None else str(value)
    if text.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{text}"
    return text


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


def update_requester_fields(
    ref_no: str,
    updates: dict[str, Any],
    dsn: str | None = None,
) -> tuple[dict[str, Any] | None, dict[str, dict[str, str | None]]]:
    """Updates allowlisted requester fields, locks only actually changed columns, and returns (record, audit_changes).

    For `citizen_id`, recomputes `citizen_id_hash` and `citizen_id_last4` with the existing logic,
    locks all three columns together, and masks the audit diff to only the last 4 digits.
    """
    ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT *
            FROM public.user_requests
            WHERE {where_sql}
            FOR UPDATE
            """,
            (param,),
        )
        row = cursor.fetchone()
        if not row:
            return None, {}

        set_clauses: list[str] = []
        set_params: list[Any] = []
        locked_to_add: list[str] = []
        audit_changes: dict[str, dict[str, str | None]] = {}

        for field_name, raw_value in updates.items():
            column = REQUESTER_FIELD_TO_COLUMN.get(field_name)
            if not column:
                continue

            if column == "citizen_id":
                from .security import decrypt_citizen_id

                current_plain = (
                    decrypt_citizen_id(row.get("citizen_id")) or ""
                ).strip()
                current_last4 = row.get("citizen_id_last4")
                cleaned_raw = "" if raw_value is None else str(raw_value).strip()
                new_digits = re.sub(r"\D", "", cleaned_raw)
                new_plain = new_digits if new_digits else None
                if (new_plain or "") == current_plain:
                    continue

                new_encrypted = encrypt_citizen_id(new_plain)
                new_hash, new_last4 = compute_citizen_id_hmac(new_plain)
                set_clauses.extend(
                    [
                        "citizen_id = %s",
                        "citizen_id_hash = %s",
                        "citizen_id_last4 = %s",
                    ]
                )
                set_params.extend([new_encrypted, new_hash, new_last4])
                locked_to_add.extend(CITIZEN_ID_LOCKED_COLUMNS)
                audit_changes["citizen_id"] = {
                    "old": current_last4,
                    "new": new_last4,
                }
            elif column == "employee_id":
                current_val = row.get(column) or ""
                new_val = _clean_emp_id(raw_value)
                if (new_val or "") == current_val:
                    continue
                set_clauses.append(f"{column} = %s")
                set_params.append(new_val)
                locked_to_add.append(column)
                audit_changes[field_name] = {
                    "old": current_val or None,
                    "new": new_val,
                }
            else:
                current_val = row.get(column) or ""
                text_in = "" if raw_value is None else str(raw_value)
                new_val = _clean_text(normalize_thai_text(text_in))
                if (new_val or "") == current_val:
                    continue
                set_clauses.append(f"{column} = %s")
                set_params.append(new_val)
                locked_to_add.append(column)
                audit_changes[field_name] = {
                    "old": current_val or None,
                    "new": new_val,
                }

        if set_clauses:
            existing_locked = list(row.get("manually_edited_fields") or [])
            merged_locked = list(dict.fromkeys(existing_locked + locked_to_add))
            set_clauses.append("manually_edited_fields = %s")
            set_params.append(merged_locked)
            set_params.append(row["id"])
            cursor.execute(
                f"""
                UPDATE public.user_requests
                SET {", ".join(set_clauses)}
                WHERE id = %s
                """,
                set_params,
            )
            conn.commit()

        cursor.execute(
            """
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            WHERE ur.id = %s
            """,
            (row["id"],),
        )
        updated_row = cursor.fetchone()
        if not updated_row:
            return None, audit_changes
        hydrated = _hydrate_requests(cursor, [updated_row], include_history=True)
        return hydrated[0], audit_changes
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_record_by_ref_no(ref_no: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Retrieves a single normalized request record by ID or Ref No, including status_history."""
    ensure_db_initialized(dsn)
    where_sql, param = _request_lookup_clause(ref_no, alias="ur")
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            WHERE {where_sql}
            """,
            (param,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        hydrated = _hydrate_requests(cursor, [row], include_history=True)
        return hydrated[0]
    finally:
        conn.close()


def get_existing_request_statuses_by_ref_nos(
    ref_nos: list[str], dsn: str | None = None
) -> dict[str, str]:
    """Batch-fetches {ref_no: status} for the given ref_nos in a single query."""
    clean_refs = list(
        dict.fromkeys(r.strip() for r in ref_nos if isinstance(r, str) and r.strip())
    )
    if not clean_refs:
        return {}
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ref_no, status
            FROM public.user_requests
            WHERE ref_no = ANY(%s)
            """,
            (clean_refs,),
        )
        return {
            row["ref_no"]: str(row["status"] or "pending") for row in cursor.fetchall()
        }
    finally:
        conn.close()


def get_open_requests(dsn: str | None = None) -> list[dict[str, Any]]:
    """Returns all open (pending) requests with id, ref_no, and status."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, ref_no, status
            FROM public.user_requests
            WHERE status = 'pending'
            ORDER BY id ASC
            """
        )
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def mark_requests_auto_closed(
    request_ids: list[int],
    reason: str = "ปิดเคสอัตโนมัติ",
    note: str = "ปิดเคสอัตโนมัติ",
    dsn: str | None = None,
) -> int:
    """Marks pending requests as completed with auto_closed=TRUE and logs status history."""
    clean_ids = list(dict.fromkeys(int(rid) for rid in request_ids))
    if not clean_ids:
        return 0
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT set_config('app.current_user_id', '', TRUE)")
        cursor.execute(
            "SELECT set_config('app.current_username', 'system:auto_close', TRUE)"
        )
        cursor.execute(
            """
            UPDATE public.user_requests
            SET status = 'completed',
                completed_by = NULL,
                completed_at = CURRENT_TIMESTAMP,
                auto_closed = TRUE,
                auto_closed_at = CURRENT_TIMESTAMP,
                auto_closed_reason = %s
            WHERE id = ANY(%s)
              AND status = 'pending'
            RETURNING id
            """,
            (reason, clean_ids),
        )
        updated_ids = [int(row["id"]) for row in cursor.fetchall()]
        if updated_ids and note:
            cursor.execute(
                """
                UPDATE public.request_status_history
                SET note = %s
                WHERE request_id = ANY(%s)
                  AND to_status = 'completed'
                  AND changed_by_username = 'system:auto_close'
                  AND note IS NULL
                """,
                (note, updated_ids),
            )
        conn.commit()
        return len(updated_ids)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


# ==========================================
# Authentication & User Management (RBAC)
# ==========================================


def save_request_audit_trails(
    ref_no: str,
    trails: list[dict[str, Any]],
    dsn: str | None = None,
) -> int:
    """Replaces and saves portal Audit Trail rows for a given request ref_no."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref or not trails:
        return 0

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.user_requests WHERE ref_no = %s LIMIT 1",
            (clean_ref,),
        )
        req_row = cursor.fetchone()
        if not req_row:
            return 0
        request_id = req_row["id"]

        cursor.execute(
            "DELETE FROM public.request_audit_trails WHERE request_id = %s",
            (request_id,),
        )

        inserted = 0
        for idx, item in enumerate(trails, start=1):
            raw_json = item.get("raw_data", "")
            if not isinstance(raw_json, str):
                raw_json = json.dumps(raw_json, ensure_ascii=False)
            cursor.execute(
                """
                INSERT INTO public.request_audit_trails (
                    request_id, ref_no, seq, action_by, action,
                    status, comment, action_at, raw_data
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    request_id,
                    clean_ref,
                    int(item.get("seq") or idx),
                    _clean_text(item.get("action_by", "")),
                    _clean_text(item.get("action", "")),
                    _clean_text(item.get("status", "")),
                    _clean_text(item.get("comment", "")),
                    _clean_text(item.get("action_at", "")),
                    _clean_text(raw_json),
                ),
            )
            inserted += 1

        conn.commit()
        return inserted
    finally:
        conn.close()


def get_request_audit_trails(
    ref_no: str,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Fetches portal Audit Trail rows for a request (by ID or Ref No) ordered by seq ASC."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref:
        return []

    where_sql, param = (
        ("request_id = %s", int(clean_ref))
        if clean_ref.isdigit()
        else ("ref_no = %s", clean_ref)
    )
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT id, request_id, ref_no, seq, action_by, action,
                   status, comment, action_at, raw_data, synced_at
            FROM public.request_audit_trails
            WHERE {where_sql}
            ORDER BY seq ASC, id ASC
            """,
            (param,),
        )
        rows = cursor.fetchall()
        results: list[dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            if d.get("synced_at") is not None:
                d["synced_at"] = str(d["synced_at"])
            results.append(d)
        return results
    finally:
        conn.close()
