"""Business logic for urgent requests, PDF parsing/storage, and encrypted passwords."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, BinaryIO

from cryptography.exceptions import InvalidTag

from ..core.config import get_settings
from ..core.exceptions import (
    AuthorizationError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from ..core.urgent_crypto import decrypt_urgent_password, encrypt_urgent_password
from ..db import urgent as urgent_db
from ..db.audit import record_audit_log
from ..db.common import ACCOUNT_TYPE_KEY_MAP, _clean_text, _normalize_req_type
from ..db.hospitals import match_hospital_ids_by_labels
from ..form_parser import parse_form_pdf
from . import pdf_storage

logger = logging.getLogger(__name__)


def _ensure_access(urgent_id: int, user: dict[str, Any]) -> None:
    if not urgent_db.user_can_access_urgent_request(
        urgent_id, int(user["id"]), str(user.get("role", ""))
    ):
        raise AuthorizationError(
            "You do not have permission to access this urgent request"
        )


def _ensure_write_access(urgent_id: int, user: dict[str, Any]) -> None:
    role = str(user.get("role", ""))
    if role not in ("admin", "operator"):
        raise AuthorizationError(
            "You do not have permission to modify this urgent request"
        )
    _ensure_access(urgent_id, user)


def _audit(
    action: str,
    user: dict[str, Any],
    target_id: int | str,
    details: dict[str, Any] | None = None,
    status: str = "success",
) -> None:
    record_audit_log(
        action=action,
        user_id=user.get("id"),
        username=str(user.get("username", "")),
        role=str(user.get("role", "")),
        target_type="urgent_request",
        target_id=str(target_id),
        details=details or {},
        status=status,
    )


def parse_pdf_draft(
    stream: BinaryIO,
    raw_filename: str | None,
    user: dict[str, Any],
) -> dict[str, Any]:
    """Validates and stores a draft PDF, extracts form fields without rejecting missing Ref No."""
    token, info = pdf_storage.save_temp_pdf(stream, raw_filename)
    temp_path = pdf_storage.get_temp_pdf_path(token)

    warnings: list[str] = []
    parsed_ok = False
    record: dict[str, str] = {}

    try:
        record = parse_form_pdf(str(temp_path))
        has_any = any(
            _clean_text(record.get(k))
            for k in (
                "ชื่อผู้ขอ (ภาษาไทย)",
                "ชื่อผู้ขอ (ภาษาอังกฤษ)",
                "รหัสพนักงานผู้ขอ",
                "โรงพยาบาล",
            )
        )
        parsed_ok = has_any
        if not has_any:
            warnings.append("ไม่พบข้อมูลหลักในไฟล์ PDF กรุณากรอกข้อมูลด้วยตนเอง")
    except Exception:
        logger.warning("Failed to parse urgent PDF draft (file=%s)", info.original_name)
        warnings.append("ไม่สามารถอ่านข้อมูลจากไฟล์ PDF ได้ กรุณากรอกข้อมูลด้วยตนเอง")

    raw_hospital = _clean_text(record.get("โรงพยาบาล")) or ""
    hospital_labels = [
        lbl.strip()
        for lbl in raw_hospital.split(",")
        if lbl.strip() and lbl.strip() != "No Data"
    ]
    hospital_ids: list[int] = []
    if hospital_labels:
        try:
            hospital_ids = match_hospital_ids_by_labels(hospital_labels)
        except Exception:
            logger.warning(
                "Failed to auto-match hospitals for urgent PDF (labels=%s)",
                hospital_labels,
            )
            warnings.append("ไม่สามารถจับคู่ชื่อโรงพยาบาลอัตโนมัติได้ กรุณาเลือกโรงพยาบาลเอง")

    account_codes: list[str] = []
    for code, key in ACCOUNT_TYPE_KEY_MAP.items():
        val = (record.get(key) or "").strip().upper()
        if val in ("Y", "YES", "1", "TRUE", "✓", "☑"):
            account_codes.append(code)

    result = {
        "temp_token": token,
        "original_name": info.original_name,
        "size_bytes": info.size_bytes,
        "parsed_ok": parsed_ok,
        "warnings": warnings,
        "request_id": _clean_text(record.get("Ref No")) or "",
        "req_type": _normalize_req_type(record.get("ประเภทการขอ")),
        "name_th": _clean_text(record.get("ชื่อผู้ขอ (ภาษาไทย)")) or "",
        "name_en": _clean_text(record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)")) or "",
        "employee_id": _clean_text(record.get("รหัสพนักงานผู้ขอ")) or "",
        "position": _clean_text(record.get("ตำแหน่ง")) or "",
        "department_affil": _clean_text(record.get("สังกัด")) or "",
        "division": _clean_text(record.get("ฝ่าย")) or "",
        "department": _clean_text(record.get("แผนก")) or "",
        "additional_info": _clean_text(record.get("ข้อมูลเพิ่มเติม")) or "",
        "hospital_ids": hospital_ids,
        "hospital_labels": hospital_labels,
        "account_codes": account_codes,
    }

    _audit(
        "URGENT_PDF_PARSE",
        user,
        token,
        {
            "original_name": info.original_name,
            "parsed_ok": parsed_ok,
            "size_bytes": info.size_bytes,
        },
    )
    return result


def create_urgent(
    payload: dict[str, Any],
    user: dict[str, Any],
    *,
    initial_password: str | None = None,
) -> dict[str, Any]:
    pdf_meta: dict[str, Any] | None = None
    temp_token = (payload.get("pdf_temp_token") or "").strip()
    if temp_token:
        stored = pdf_storage.promote_temp_pdf(
            temp_token, original_name=payload.get("pdf_original_name")
        )
        pdf_meta = {
            "storage_key": stored.storage_key,
            "original_name": stored.original_name,
            "size_bytes": stored.size_bytes,
            "sha256": stored.sha256,
        }

    created = urgent_db.create_urgent_request(
        payload=payload,
        created_by=int(user["id"]) if user.get("id") is not None else None,
        pdf_meta=pdf_meta,
    )
    _audit(
        "URGENT_CREATE",
        user,
        created["id"],
        {
            "urgent_code": created["urgent_code"],
            "request_id": created.get("request_id"),
            "has_pdf": created["has_pdf"],
            "req_type": created["req_type"],
            "auto_matched": created.get("match_status") == "matched",
        },
    )
    if initial_password and initial_password.strip():
        created = set_password(created["id"], initial_password, user)
    return created


def get_urgent(urgent_id: int, user: dict[str, Any]) -> dict[str, Any]:
    item = urgent_db.get_urgent_request_by_id(urgent_id)
    if not item:
        raise NotFoundError("Urgent request not found")
    _ensure_access(urgent_id, user)
    return item


def list_urgent(
    user: dict[str, Any],
    *,
    q: str = "",
    status: str = "all",
    match_status: str = "all",
    hospital: str | None = None,
    assignee: str | None = None,
    page: int = 1,
    limit: int = 20,
) -> dict[str, Any]:
    role = str(user.get("role", ""))
    operator_user_id = int(user["id"]) if role == "operator" else None
    assignee_user_id: int | None = None
    if assignee == "me":
        assignee_user_id = int(user["id"])
    elif assignee and assignee.isdigit():
        assignee_user_id = int(assignee)

    return urgent_db.list_urgent_requests(
        search_query=q,
        status_filter=status,
        match_status_filter=match_status,
        hospital_code=hospital,
        assignee_user_id=assignee_user_id,
        operator_user_id=operator_user_id,
        page=page,
        limit=limit,
    )


def update_urgent(
    urgent_id: int, payload: dict[str, Any], user: dict[str, Any]
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    updated = urgent_db.update_urgent_request(urgent_id, payload)
    if not updated:
        raise NotFoundError("Urgent request not found")

    _audit(
        "URGENT_UPDATE",
        user,
        urgent_id,
        {"urgent_code": updated["urgent_code"], "fields": sorted(payload.keys())},
    )
    return updated


def change_status(
    urgent_id: int, new_status: str, user: dict[str, Any]
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    if existing["status"] == "completed" and new_status != "completed":
        if str(user.get("role", "")) != "admin":
            raise AuthorizationError(
                "Only administrators can reopen a completed urgent request"
            )

    updated, old_status = urgent_db.update_urgent_status(
        urgent_id, new_status, int(user["id"]) if user.get("id") is not None else None
    )
    if not updated:
        raise NotFoundError("Urgent request not found")

    _audit(
        "URGENT_STATUS_CHANGE",
        user,
        urgent_id,
        {
            "urgent_code": updated["urgent_code"],
            "from_status": old_status,
            "to_status": new_status,
        },
    )
    return updated


def upload_pdf_for_urgent(
    urgent_id: int,
    stream: BinaryIO,
    raw_filename: str | None,
    user: dict[str, Any],
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    stored = pdf_storage.store_pdf_upload(stream, raw_filename)
    old_key, updated = urgent_db.set_urgent_pdf_metadata(
        urgent_id,
        storage_key=stored.storage_key,
        original_name=stored.original_name,
        size_bytes=stored.size_bytes,
        sha256=stored.sha256,
    )
    if not updated:
        pdf_storage.delete_pdf_file(stored.storage_key)
        raise NotFoundError("Urgent request not found")

    if old_key and old_key != stored.storage_key:
        pdf_storage.delete_pdf_file(old_key)

    _audit(
        "URGENT_PDF_UPLOAD",
        user,
        urgent_id,
        {
            "urgent_code": updated["urgent_code"],
            "original_name": stored.original_name,
            "size_bytes": stored.size_bytes,
        },
    )
    return updated


def get_pdf_for_download(
    urgent_id: int, user: dict[str, Any], *, disposition: str = "attachment"
) -> tuple[Path, str]:
    role = str(user.get("role", ""))
    if role not in ("admin", "operator"):
        raise AuthorizationError("You do not have permission to download urgent PDFs")
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_access(urgent_id, user)

    meta = urgent_db.get_urgent_pdf_metadata(urgent_id)
    if not meta:
        raise NotFoundError("No PDF file attached to this urgent request")
    path = pdf_storage.resolve_stored_pdf_path(str(meta["pdf_storage_key"]))
    original_name = pdf_storage.sanitize_pdf_filename(meta.get("pdf_original_name"))

    _audit(
        "URGENT_PDF_DOWNLOAD",
        user,
        urgent_id,
        {
            "urgent_code": existing["urgent_code"],
            "original_name": original_name,
            "disposition": disposition,
        },
    )
    return path, original_name


def set_password(
    urgent_id: int,
    plaintext: str,
    user: dict[str, Any],
    *,
    retention_days: int | None = None,
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    settings = get_settings()
    default_days = (
        settings.URGENT_PASSWORD_COMPLETED_RETENTION_DAYS
        if existing["status"] == "completed"
        else settings.URGENT_PASSWORD_RETENTION_DAYS
    )
    days = max(
        1, min(retention_days if retention_days is not None else default_days, 90)
    )
    expires_at = datetime.now(UTC) + timedelta(days=days)

    ciphertext, key_version = encrypt_urgent_password(plaintext, urgent_id)
    urgent_db.set_urgent_password_ciphertext(
        urgent_id,
        ciphertext=ciphertext,
        key_version=key_version,
        expires_at=expires_at,
    )
    # Deliberately never log or audit plaintext password
    _audit(
        "URGENT_PASSWORD_SET",
        user,
        urgent_id,
        {
            "urgent_code": existing["urgent_code"],
            "expires_at": expires_at.isoformat(),
            "retention_days": days,
        },
    )
    updated = urgent_db.get_urgent_request_by_id(urgent_id)
    if not updated:
        raise NotFoundError("Urgent request not found")
    return updated


def reveal_password(
    urgent_id: int, user: dict[str, Any], *, purpose: str = "view"
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    row = urgent_db.get_urgent_password_ciphertext(urgent_id)
    if not row or not row.get("password_ciphertext"):
        raise NotFoundError("No password is stored for this urgent request")

    exp = row.get("password_expires_at")
    if exp is not None:
        exp_dt = exp if isinstance(exp, datetime) else datetime.fromisoformat(str(exp))
        if exp_dt.tzinfo is None:
            exp_dt = exp_dt.replace(tzinfo=UTC)
        if exp_dt <= datetime.now(UTC):
            urgent_db.purge_urgent_password(urgent_id)
            _audit(
                "URGENT_PASSWORD_AUTO_PURGED",
                user,
                urgent_id,
                {"reason": "expired_on_read"},
            )
            raise NotFoundError("Stored password has expired and was purged")

    try:
        plaintext = decrypt_urgent_password(
            row["password_ciphertext"],
            urgent_id,
            key_version=str(row.get("password_key_version") or "v1"),
        )
    except InvalidTag:
        logger.error(
            "Integrity check failed decrypting urgent password (id=%s)", urgent_id
        )
        raise ValidationError("Unable to decrypt stored password")

    action = "URGENT_PASSWORD_COPY" if purpose == "copy" else "URGENT_PASSWORD_VIEW"
    _audit(
        action,
        user,
        urgent_id,
        {"urgent_code": existing["urgent_code"]},
    )
    return {
        "password": plaintext,
        "expires_at": exp.isoformat()
        if hasattr(exp, "isoformat")
        else (str(exp) if exp else None),
    }


def delete_password(urgent_id: int, user: dict[str, Any]) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    urgent_db.purge_urgent_password(urgent_id)
    _audit(
        "URGENT_PASSWORD_DELETE",
        user,
        urgent_id,
        {"urgent_code": existing["urgent_code"]},
    )
    updated = urgent_db.get_urgent_request_by_id(urgent_id)
    if not updated:
        raise NotFoundError("Urgent request not found")
    return updated


def confirm_match(
    urgent_id: int, request_id: int, user: dict[str, Any]
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    try:
        updated = urgent_db.confirm_urgent_match(
            urgent_id,
            request_id,
            int(user["id"]) if user.get("id") is not None else None,
        )
    except ValueError as exc:
        raise ConflictError(str(exc))

    _audit(
        "URGENT_MATCH_CONFIRMED",
        user,
        urgent_id,
        {"urgent_code": existing["urgent_code"], "request_id": request_id},
    )
    return updated


def reject_match(
    urgent_id: int, request_id: int, user: dict[str, Any]
) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    updated = urgent_db.reject_urgent_match_candidate(
        urgent_id, request_id, int(user["id"]) if user.get("id") is not None else None
    )
    if not updated:
        raise NotFoundError("Urgent request not found")

    _audit(
        "URGENT_MATCH_REJECTED",
        user,
        urgent_id,
        {"urgent_code": existing["urgent_code"], "request_id": request_id},
    )
    return updated


def check_ref_no(
    ref_no: str,
    *,
    exclude_urgent_id: int | None = None,
) -> dict[str, Any]:
    return urgent_db.lookup_portal_request_by_ref_no(
        ref_no, exclude_urgent_id=exclude_urgent_id
    )


def unlink_match(urgent_id: int, user: dict[str, Any]) -> dict[str, Any]:
    existing = urgent_db.get_urgent_request_by_id(urgent_id)
    if not existing:
        raise NotFoundError("Urgent request not found")
    _ensure_write_access(urgent_id, user)

    updated = urgent_db.unlink_urgent_match(
        urgent_id, int(user["id"]) if user.get("id") is not None else None
    )
    if not updated:
        raise NotFoundError("Urgent request not found")

    _audit(
        "URGENT_MATCH_UNLINKED",
        user,
        urgent_id,
        {
            "urgent_code": existing["urgent_code"],
            "previous_request_id": existing.get("matched_request_id"),
        },
    )
    return updated


def delete_urgent(urgent_id: int, user: dict[str, Any]) -> dict[str, Any]:
    """Deletes an urgent request permanently (Admin only) and removes any attached PDF."""
    if str(user.get("role", "")) != "admin":
        raise AuthorizationError("Only administrators can delete urgent requests")

    deleted = urgent_db.delete_urgent_request(urgent_id)
    if not deleted:
        raise NotFoundError("Urgent request not found")

    pdf_storage_key = deleted.get("pdf_storage_key")
    if pdf_storage_key:
        pdf_storage.delete_pdf_file(str(pdf_storage_key))

    _audit(
        "URGENT_DELETE",
        user,
        urgent_id,
        {
            "urgent_code": deleted["urgent_code"],
            "had_pdf": bool(pdf_storage_key),
        },
    )
    return deleted
