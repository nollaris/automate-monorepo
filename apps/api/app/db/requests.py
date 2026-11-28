"""Request writes, assignments, status transitions, and audit trails."""

import csv
import hashlib
import io
import json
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
from .request_queries import _hydrate_requests
from .security import compute_citizen_id_hmac, encrypt_citizen_id


def _infer_hospital_group(label: str) -> str:
    low = label.lower()
    if ("พญาไท" in label and "พหล" in label) or "ประสิทธิ" in label:
        return "prasit"
    if "พญาไท" in label or "phyathai" in low:
        return "phyathai"
    if "เปาโล" in label or "paolo" in low:
        return "paolo"
    return "other"


def _hospital_lookup_candidates(label: str) -> list[str]:
    """Returns normalized Thai hospital name variants (โรงพยาบาล <-> รพ.) for lookup."""
    clean = label.strip()
    candidates = [clean]
    if clean.startswith("โรงพยาบาล"):
        rest = clean.removeprefix("โรงพยาบาล").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"รพ.{rest}"])
    elif clean.startswith("รพ."):
        rest = clean.removeprefix("รพ.").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"โรงพยาบาล{rest}", f"โรงพยาบาล {rest}"])
    return list(dict.fromkeys(candidates))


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
            name_th = COALESCE(EXCLUDED.name_th, public.user_requests.name_th),
            name_en = COALESCE(EXCLUDED.name_en, public.user_requests.name_en),
            employee_id = COALESCE(EXCLUDED.employee_id, public.user_requests.employee_id),
            citizen_id = COALESCE(EXCLUDED.citizen_id, public.user_requests.citizen_id),
            citizen_id_hash = COALESCE(EXCLUDED.citizen_id_hash, public.user_requests.citizen_id_hash),
            citizen_id_last4 = COALESCE(EXCLUDED.citizen_id_last4, public.user_requests.citizen_id_last4),
            position = COALESCE(EXCLUDED.position, public.user_requests.position),
            department_affil = COALESCE(EXCLUDED.department_affil, public.user_requests.department_affil),
            division = COALESCE(EXCLUDED.division, public.user_requests.division),
            department = COALESCE(EXCLUDED.department, public.user_requests.department),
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

    # Sync M:N hospitals
    cursor.execute(
        "DELETE FROM public.request_hospitals WHERE request_id = %s", (request_id,)
    )
    for label in dict.fromkeys(hosp_labels):
        candidates = _hospital_lookup_candidates(label)
        cursor.execute(
            """
            SELECT id FROM public.hospitals
            WHERE name_th = ANY(%s) OR code = upper(%s)
            LIMIT 1
            """,
            (candidates, label),
        )
        hosp_row = cursor.fetchone()
        if not hosp_row:
            auto_code = (
                "AUTO_" + hashlib.md5(label.encode("utf-8")).hexdigest()[:8].upper()
            )
            cursor.execute(
                """
                INSERT INTO public.hospitals (code, name_th, hospital_group)
                VALUES (%s, %s, %s)
                ON CONFLICT (name_th) DO UPDATE SET name_th = EXCLUDED.name_th
                RETURNING id
                """,
                (auto_code, label, _infer_hospital_group(label)),
            )
            hosp_row = cursor.fetchone()

        cursor.execute(
            """
            INSERT INTO public.request_hospitals (request_id, hospital_id, raw_label)
            VALUES (%s, %s, %s)
            ON CONFLICT (request_id, hospital_id) DO NOTHING
            """,
            (request_id, hosp_row["id"], label),
        )

    # Sync M:N requested accounts
    cursor.execute(
        "DELETE FROM public.request_accounts WHERE request_id = %s", (request_id,)
    )
    for code, form_key in ACCOUNT_TYPE_KEY_MAP.items():
        raw_val = _clean_text(record.get(form_key))
        if raw_val:
            cursor.execute(
                """
                INSERT INTO public.request_accounts (request_id, account_type_id, raw_value)
                SELECT %s, id, %s
                FROM public.account_types
                WHERE code = %s
                ON CONFLICT (request_id, account_type_id)
                DO UPDATE SET raw_value = EXCLUDED.raw_value
                """,
                (request_id, raw_val, code),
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
        for uid in target_user_ids:
            cursor.execute(
                """
                INSERT INTO public.request_assignees (request_id, user_id, assignment_source)
                VALUES (%s, %s, 'auto')
                ON CONFLICT (request_id, user_id) DO NOTHING
                """,
                (request_id, uid),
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
