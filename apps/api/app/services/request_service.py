"""HTTP-independent request domain rules, access checks, and orchestration."""

import re
from typing import Any

from .. import database as db
from ..core.exceptions import AuthorizationError, NotFoundError, ValidationError
from ..db import request_queries
from ..form_parser import is_empty_or_no_data
from ..schemas.request import (
    CandidatesData,
    RequesterUpdatePayload,
    StatusUpdateData,
)

TITLE_PREFIX_PATTERN = re.compile(
    r"^(?:"
    r"Adjunct|Clinical|Acting|Visiting|Honorary|"
    r"Assoc(?:iate)?\.?\s*Prof(?:essor)?|Asst(?:istant)?\.?\s*Prof(?:essor)?|Prof(?:essor)?|"
    r"Doctor|Dr|Mr|Mrs|Ms|Miss|Khun|"
    r"Pol\.?\s*(?:Gen|Lt|Col|Maj)?|Gen|Col|Capt|Lt"
    r")(?:\.|\s)+",
    re.IGNORECASE,
)

CREDENTIAL_SUFFIX_PATTERN = re.compile(
    r"(?:[\s,.]+(?:M\.?\s*D\.?|Ph\.?\s*D\.?|M\.?\s*S\.?|Dr\.?))+\s*$",
    re.IGNORECASE,
)


def clean_english_name(raw_name: str) -> str:
    """Strips academic, honorific, and credential suffixes from an English name string."""
    if not raw_name:
        return ""
    cleaned = raw_name.strip()
    while True:
        cleaned = re.sub(r"^[\s.,]+", "", cleaned)
        new_cleaned = TITLE_PREFIX_PATTERN.sub("", cleaned).strip()
        if new_cleaned == cleaned:
            break
        cleaned = new_cleaned

    cleaned = CREDENTIAL_SUFFIX_PATTERN.sub("", cleaned).strip()
    return cleaned


def generate_username_candidates(en_name: str, emp_id: str) -> list[str]:
    """Generates candidate AD/email usernames from an English name and employee ID."""
    safe_emp_id = "" if is_empty_or_no_data(emp_id) else emp_id.strip()
    fallback = safe_emp_id.lower() if safe_emp_id else "user.gen"

    if is_empty_or_no_data(en_name):
        return [fallback]

    clean = clean_english_name(en_name)
    if is_empty_or_no_data(clean):
        return [fallback]

    parts = clean.split()
    if not parts:
        return [fallback]

    first_name = re.sub(r"[^a-zA-Z]", "", parts[0] or "").lower()[:9]
    if len(parts) < 2:
        return [first_name[:12] or fallback]

    last_name = re.sub(r"[^a-zA-Z]", "", parts[-1] or "").lower()
    if not last_name and len(parts) > 2:
        last_name = re.sub(r"[^a-zA-Z]", "", parts[1] or "").lower()

    if not first_name or not last_name:
        return [fallback]

    candidates: list[str] = []

    def add(val: str) -> None:
        if val and val not in candidates:
            candidates.append(val)

    add(f"{first_name}_{last_name[:3]}")
    for i in range(3, len(last_name)):
        add(f"{first_name}_{last_name[:2]}{last_name[i]}")
    for length in range(4, len(last_name) + 1):
        add(f"{first_name}_{last_name[:length]}")

    return candidates


def resolve_operator_user_id(current_user: dict[str, Any]) -> int | None:
    """Returns the user ID when the actor is an operator, otherwise None."""
    return int(current_user["id"]) if current_user.get("role") == "operator" else None


async def resolve_assigned_user_id(
    current_user: dict[str, Any], assignee: str | None
) -> int | None:
    """Operators always see only their assigned requests; admin/audit may filter by assignee."""
    if current_user.get("role") == "operator":
        return int(current_user["id"])
    if not assignee or assignee == "all":
        return None
    clean = assignee.strip()
    if clean == "me":
        return int(current_user["id"])
    if clean.isdigit():
        return int(clean)
    target = await db.get_user_by_username(clean)
    return int(target["id"]) if target else -1


async def ensure_operator_can_access(ref_no: str, current_user: dict[str, Any]) -> None:
    """Raises AuthorizationError if an operator accesses a request outside their assigned hospital sites."""
    if current_user.get("role") != "operator":
        return
    user_id = int(current_user["id"])
    if not (
        await db.is_user_assigned_to_request(ref_no, user_id)
        or await request_queries.does_user_cover_request_hospital(ref_no, user_id)
    ):
        raise AuthorizationError("You are not assigned to this request")


async def get_authorized_request(
    ref_no: str, current_user: dict[str, Any]
) -> dict[str, Any]:
    """Fetches a request by Ref No and enforces operator assignment access."""
    record = await db.get_record_by_ref_no(ref_no)
    if not record:
        raise NotFoundError(f"Request record not found for Ref No: {ref_no}")
    await ensure_operator_can_access(ref_no, current_user)
    return record


async def get_candidates_for_request(
    ref_no: str, current_user: dict[str, Any]
) -> CandidatesData:
    record = await get_authorized_request(ref_no, current_user)
    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    return CandidatesData(ref_no=ref_no, candidates=candidates)


async def get_audit_trails_for_request(
    ref_no: str, current_user: dict[str, Any]
) -> list[dict[str, Any]]:
    await get_authorized_request(ref_no, current_user)
    return await db.get_request_audit_trails(ref_no)


async def update_requester_info(
    ref_no: str,
    payload: RequesterUpdatePayload,
    actor: dict[str, Any],
) -> dict[str, Any]:
    """Updates allowlisted requester fields with RBAC, completed-case protection, and masked audit logging."""
    record = await get_authorized_request(ref_no, actor)
    if record.get("status") == "completed" and actor.get("role") != "admin":
        raise AuthorizationError("Only admins can edit a completed request")

    updates = {
        field_name: getattr(payload, field_name)
        for field_name in payload.model_fields_set
        if field_name in db.REQUESTER_FIELD_TO_COLUMN
    }
    if not updates:
        raise ValidationError("At least one requester field must be provided")

    updated_record, audit_changes = await db.update_requester_fields(ref_no, updates)
    if not updated_record:
        raise NotFoundError(f"Request record not found for Ref No: {ref_no}")

    if audit_changes:
        await db.record_audit_log(
            action="REQUEST_REQUESTER_UPDATE",
            user_id=actor.get("id"),
            username=actor.get("username", ""),
            role=actor.get("role", ""),
            target_type="request",
            target_id=updated_record.get("Ref No") or ref_no,
            details={
                "changed_fields": list(audit_changes.keys()),
                "changes": audit_changes,
            },
            status="success",
        )

    return updated_record


async def update_request_status(ref_no: str, actor: dict[str, Any]) -> StatusUpdateData:
    record = await get_authorized_request(ref_no, actor)
    if record.get("status") == "completed" and actor.get("role") != "admin":
        raise AuthorizationError("Only admins can re-open a completed request")
    result = await db.toggle_request_status_detail(
        ref_no=ref_no,
        actor_user_id=actor.get("id"),
        actor_username=actor.get("username", ""),
    )
    await db.record_audit_log(
        action="REQUEST_STATUS_UPDATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", ""),
        target_type="request",
        target_id=ref_no,
        details={
            "status": result["status"],
            "completed_by": result["completed_by"],
            "completed_by_username": result["completed_by_username"],
        },
        status="success",
    )
    return StatusUpdateData(
        ref_no=ref_no,
        status=result["status"],
        completed_by=result["completed_by"],
        completed_by_username=result["completed_by_username"],
        completed_at=result["completed_at"],
    )


async def delete_request_record(ref_no: str, admin: dict[str, Any]) -> None:
    deleted = await db.delete_record_by_ref_no(ref_no)
    if not deleted:
        raise NotFoundError(f"Request record not found for Ref No: {ref_no}")
    await db.record_audit_log(
        action="REQUEST_DELETE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="request",
        target_id=ref_no,
        details=f"Admin deleted request Ref No: {ref_no}",
        status="success",
    )


async def list_paginated_requests(
    *,
    current_user: dict[str, Any],
    search_query: str = "",
    status_filter: str = "all",
    scope_filter: str = "all",
    hospital_filter: str | None = None,
    assignee: str | None = None,
    page: int = 1,
    limit: int = 20,
    sort_by: str = "ref_no",
    order: str = "asc",
) -> dict[str, Any]:
    operator_user_id = resolve_operator_user_id(current_user)
    assigned_user_id = (
        None
        if operator_user_id is not None
        else await resolve_assigned_user_id(current_user, assignee)
    )
    return await db.get_paginated_records(
        search_query=search_query,
        status_filter=status_filter,
        scope_filter=scope_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
        page=page,
        limit=limit,
        sort_by=sort_by,
        order=order,
    )


async def get_requests_summary(
    *,
    current_user: dict[str, Any],
    search_query: str | None = None,
    status_filter: str = "all",
    hospital_filter: str | None = None,
    assignee: str | None = None,
) -> dict[str, Any]:
    operator_user_id = resolve_operator_user_id(current_user)
    assigned_user_id = (
        None
        if operator_user_id is not None
        else await resolve_assigned_user_id(current_user, assignee)
    )
    return await db.get_requests_summary(
        search_query=search_query,
        status_filter=status_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
    )


async def get_request_filter_options(current_user: dict[str, Any]) -> dict[str, Any]:
    operator_user_id = resolve_operator_user_id(current_user)
    return await db.get_request_filter_options(operator_user_id=operator_user_id)


async def iter_export_csv_chunks(current_user: dict[str, Any]):
    operator_user_id = resolve_operator_user_id(current_user)
    records = await db.get_all_records(operator_user_id=operator_user_id)
    return db.iter_records_csv_chunks(records)


async def clear_all_request_records(
    admin: dict[str, Any],
    *,
    details: str = "All records in PostgreSQL database cleared",
) -> None:
    await db.clear_all_records()
    await db.record_audit_log(
        action="DB_CLEAR_REQUESTS",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="user_requests",
        details=details,
        status="success",
    )


async def auto_assign_requests(admin: dict[str, Any]) -> int:
    assigned_count = await db.backfill_unassigned_requests()
    await db.record_audit_log(
        action="REQUEST_AUTO_ASSIGN_BACKFILL",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="request",
        target_id="unassigned",
        details={"assigned_requests": assigned_count},
        status="success",
    )
    return assigned_count
