import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from .. import database as db
from ..dependencies import get_current_user, require_role
from ..form_parser import COLUMNS, is_empty_or_no_data
from ..schemas.common import ApiMeta, ApiResponse, MessageData, api_success
from ..schemas.request import (
    AutoAssignResultData,
    CandidatesData,
    StatusUpdateData,
)

router = APIRouter(prefix="/api/v1/requests", tags=["requests"])


def _resolve_assigned_user_id(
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
    target = db.get_user_by_username(clean)
    return int(target["id"]) if target else -1


def _ensure_operator_can_access(ref_no: str, current_user: dict[str, Any]) -> None:
    """Raises 403 if an operator tries to access or modify a request not assigned to them."""
    if current_user.get("role") != "operator":
        return
    if not db.is_user_assigned_to_request(ref_no, int(current_user["id"])):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this request",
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

TITLE_PREFIXES = (
    "adjunct_",
    "assoc_",
    "asst_",
    "prof_",
    "dr_",
    "doctor_",
    "mr_",
    "mrs_",
    "ms_",
    "miss_",
    "khun_",
    "gen_",
    "col_",
    "capt_",
    "pol_",
)


def clean_english_name(raw_name: str) -> str:
    """
    Strips academic, honorific, and general titles as well as credential suffixes
    from an English name string. Supports chained titles like 'Adjunct Assoc.Prof.Dr.John Doe'.
    """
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

    candidates = []

    def add(val: str):
        if val and val not in candidates:
            candidates.append(val)

    add(f"{first_name}_{last_name[:3]}")
    for i in range(3, len(last_name)):
        add(f"{first_name}_{last_name[:2]}{last_name[i]}")
    for length in range(4, len(last_name) + 1):
        add(f"{first_name}_{last_name[:length]}")

    return candidates


@router.get("", response_model=ApiResponse[list[dict[str, Any]]])
@router.get("/", response_model=ApiResponse[list[dict[str, Any]]])
def get_requests(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=200),
    q: str | None = Query(default=""),
    status_filter: Literal["all", "pending", "completed"] = Query(
        default="all", alias="status"
    ),
    scope: Literal["all", "ad", "email", "internet", "webapp", "vpn"] = Query(
        default="all"
    ),
    hospital: str | None = Query(default=None),
    assignee: str | None = Query(default=None),
    sort_by: str = Query(default="ref_no"),
    order: str = Query(default="asc"),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    List user requests with server-side pagination, search filtering, status/scope/hospital/assignee filtering, and sorting.
    """
    assigned_user_id = _resolve_assigned_user_id(current_user, assignee)
    paginated = db.get_paginated_records(
        search_query=q or "",
        status_filter=status_filter,
        scope_filter=scope,
        hospital_filter=hospital,
        assigned_user_id=assigned_user_id,
        page=page,
        limit=limit,
        sort_by=sort_by,
        order=order,
    )
    meta = ApiMeta(
        page=paginated["page"],
        limit=paginated["limit"],
        total=paginated["total"],
        total_pages=paginated["total_pages"],
        columns=COLUMNS,
    )
    return api_success(data=paginated["records"], meta=meta)


@router.get("/summary", response_model=ApiResponse[dict[str, Any]])
def get_requests_summary(
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    Returns aggregate counts (total, completed, pending) and top 10 recent records.
    """
    assigned_user_id = (
        int(current_user["id"]) if current_user.get("role") == "operator" else None
    )
    summary = db.get_requests_summary(assigned_user_id=assigned_user_id)
    return api_success(data=summary)


@router.get("/filters", response_model=ApiResponse[dict[str, Any]])
def get_request_filters(
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    Returns available hospital and scope filter options from the database.
    """
    options = db.get_request_filter_options()
    return api_success(data=options)


@router.post("/auto-assign", response_model=ApiResponse[AutoAssignResultData])
def auto_assign_unassigned_requests(
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Auto-assigns existing unassigned requests based on user_hospitals mapping. (Admin only)
    """
    client_ip = request.client.host if request.client else ""
    assigned_count = db.backfill_unassigned_requests()
    db.record_audit_log(
        action="REQUEST_AUTO_ASSIGN_BACKFILL",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="request",
        target_id="unassigned",
        details={"assigned_requests": assigned_count},
        ip_address=client_ip,
        status="success",
    )
    return api_success(
        data=AutoAssignResultData(
            assigned_requests=assigned_count,
            message=f"Auto-assigned {assigned_count} unassigned request(s) based on hospital responsibilities",
        )
    )


@router.delete("", response_model=ApiResponse[MessageData])
@router.delete("/", response_model=ApiResponse[MessageData])
def clear_all_requests(
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Deletes all user request records in bulk. (Admin only)
    """
    try:
        client_ip = request.client.host if request.client else ""
        db.clear_all_records()
        db.record_audit_log(
            action="DB_CLEAR_REQUESTS",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="database",
            target_id="user_requests",
            details="All records in PostgreSQL database cleared",
            ip_address=client_ip,
            status="success",
        )
        return api_success(
            data=MessageData(
                message="All records in PostgreSQL database cleared successfully"
            )
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )


@router.get("/{ref_no:path}/candidates", response_model=ApiResponse[CandidatesData])
def get_candidates(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    record = db.get_record_by_ref_no(ref_no)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request record not found for Ref No: {ref_no}",
        )
    _ensure_operator_can_access(ref_no, current_user)

    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    return api_success(data=CandidatesData(ref_no=ref_no, candidates=candidates))


@router.get("/{ref_no:path}/audit-trails")
def get_request_audit_trails(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    """Returns portal Audit Trails synced for a given request Ref No."""
    record = db.get_record_by_ref_no(ref_no)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request record not found for Ref No: {ref_no}",
        )
    _ensure_operator_can_access(ref_no, current_user)
    trails = db.get_request_audit_trails(ref_no)
    return api_success(data={"ref_no": ref_no, "audit_trails": trails})


@router.patch("/{ref_no:path}/status", response_model=ApiResponse[StatusUpdateData])
def patch_status(
    ref_no: str,
    request: Request,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """
    Toggles the request status between pending and completed and tracks who closed the case.
    """
    try:
        record = db.get_record_by_ref_no(ref_no)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Request record not found for Ref No: {ref_no}",
            )
        _ensure_operator_can_access(ref_no, user)

        client_ip = request.client.host if request.client else ""
        result = db.toggle_request_status_detail(
            ref_no=ref_no,
            actor_user_id=user.get("id"),
            actor_username=user.get("username", ""),
        )
        db.record_audit_log(
            action="REQUEST_STATUS_UPDATE",
            user_id=user.get("id"),
            username=user.get("username", ""),
            role=user.get("role", ""),
            target_type="request",
            target_id=ref_no,
            details={
                "status": result["status"],
                "completed_by": result["completed_by"],
                "completed_by_username": result["completed_by_username"],
            },
            ip_address=client_ip,
            status="success",
        )
        return api_success(
            data=StatusUpdateData(
                ref_no=ref_no,
                status=result["status"],
                completed_by=result["completed_by"],
                completed_by_username=result["completed_by_username"],
                completed_at=result["completed_at"],
            )
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )


@router.get("/{ref_no:path}", response_model=ApiResponse[dict[str, Any]])
def get_request_detail(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    record = db.get_record_by_ref_no(ref_no)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request record not found for Ref No: {ref_no}",
        )
    _ensure_operator_can_access(ref_no, current_user)
    return api_success(data={"record": record, "columns": COLUMNS})


@router.delete("/{ref_no:path}", response_model=ApiResponse[MessageData])
def delete_request(
    ref_no: str,
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Deletes a specific user request by Ref No. (Admin only)
    """
    try:
        client_ip = request.client.host if request.client else ""
        deleted = db.delete_record_by_ref_no(ref_no)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Request record not found for Ref No: {ref_no}",
            )

        db.record_audit_log(
            action="REQUEST_DELETE",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="request",
            target_id=ref_no,
            details=f"Admin deleted request Ref No: {ref_no}",
            ip_address=client_ip,
            status="success",
        )

        return api_success(
            data=MessageData(message=f"Deleted record Ref No: {ref_no} successfully")
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )
