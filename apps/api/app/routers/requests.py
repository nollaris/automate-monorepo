import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from .. import database as db
from ..dependencies import get_current_user, require_role
from ..form_parser import COLUMNS
from ..schemas.common import ApiMeta, ApiResponse, MessageData, api_success
from ..schemas.request import (
    AccountPayload,
    CandidatesData,
    CheckUsernameData,
    RequestAccountData,
    StatusUpdateData,
)

router = APIRouter(prefix="/api/v1/requests", tags=["requests"])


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
    if not en_name or not en_name.strip():
        return [emp_id.lower()] if emp_id else ["user.gen"]

    clean = clean_english_name(en_name)
    parts = clean.split()
    if not parts:
        return [emp_id.lower()] if emp_id else ["user.gen"]

    first_name = re.sub(r"[^a-zA-Z]", "", parts[0] or "").lower()[:9]
    if len(parts) < 2:
        return [first_name[:12] or (emp_id.lower() if emp_id else "user.gen")]

    last_name = re.sub(r"[^a-zA-Z]", "", parts[-1] or "").lower()
    if not last_name and len(parts) > 2:
        last_name = re.sub(r"[^a-zA-Z]", "", parts[1] or "").lower()

    if not first_name or not last_name:
        return [emp_id.lower()] if emp_id else ["user.gen"]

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
    sort_by: str = Query(default="ref_no"),
    order: str = Query(default="asc"),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    List user requests with server-side pagination, search filtering, and sorting.
    """
    paginated = db.get_paginated_records(
        search_query=q or "", page=page, limit=limit, sort_by=sort_by, order=order
    )
    meta = ApiMeta(
        page=paginated["page"],
        limit=paginated["limit"],
        total=paginated["total"],
        total_pages=paginated["total_pages"],
        columns=COLUMNS,
    )
    return api_success(data=paginated["records"], meta=meta)


@router.delete("", response_model=ApiResponse[MessageData])
@router.delete("/", response_model=ApiResponse[MessageData])
def clear_all_requests(admin: dict[str, Any] = Depends(require_role("admin"))):
    """
    Deletes all user request records in bulk. (Admin only)
    """
    try:
        db.clear_all_records()
        return api_success(
            data=MessageData(
                message="All records in SQLite database cleared successfully"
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

    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    return api_success(data=CandidatesData(ref_no=ref_no, candidates=candidates))


@router.get(
    "/{ref_no:path}/check-username", response_model=ApiResponse[CheckUsernameData]
)
def check_username(
    ref_no: str,
    username: str = Query(..., min_length=1),
    domain: str | None = Query(default=""),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    safe_domain = domain or ""
    is_taken = db.is_username_taken(username, domain=safe_domain, exclude_ref_no=ref_no)
    return api_success(
        data=CheckUsernameData(
            available=not is_taken,
            username=username,
            domain=safe_domain,
        )
    )


@router.get("/{ref_no:path}/account", response_model=ApiResponse[RequestAccountData])
def get_or_create_account(
    ref_no: str,
    domain: str | None = Query(default=""),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    record = db.get_record_by_ref_no(ref_no)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request record not found for Ref No: {ref_no}",
        )

    account = db.get_request_account(ref_no)
    is_tainted = False
    if account and account.get("username"):
        uname = account.get("username", "").lower()
        if any(uname.startswith(prefix) for prefix in TITLE_PREFIXES):
            is_tainted = True

    if not account or is_tainted:
        candidates = generate_username_candidates(
            record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
        )
        safe_domain = domain or (account.get("domain", "") if account else "")
        chosen_username = candidates[0]
        for cand in candidates:
            if not db.is_username_taken(
                cand, domain=safe_domain, exclude_ref_no=ref_no
            ):
                chosen_username = cand
                break

        db.save_or_update_request_account(
            ref_no=ref_no,
            username=chosen_username,
            domain=safe_domain,
            status=account.get("status", "active") if account else "active",
            created_by=current_user.get("username", "system"),
        )
        account = db.get_request_account(ref_no)

    return api_success(data=account)


@router.post("/{ref_no:path}/account", response_model=ApiResponse[RequestAccountData])
def save_account(
    ref_no: str,
    payload: AccountPayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    record = db.get_record_by_ref_no(ref_no)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request record not found for Ref No: {ref_no}",
        )

    safe_domain = payload.domain or ""
    db.save_or_update_request_account(
        ref_no=ref_no,
        username=payload.username.strip(),
        domain=safe_domain,
        status="active",
        created_by=current_user.get("username", "system"),
    )
    updated = db.get_request_account(ref_no)
    return api_success(data=updated)


@router.patch("/{ref_no:path}/status", response_model=ApiResponse[StatusUpdateData])
def patch_status(
    ref_no: str, user: dict[str, Any] = Depends(require_role("admin", "operator"))
):
    """
    Toggles the request status between pending and completed.
    """
    try:
        record = db.get_record_by_ref_no(ref_no)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Request record not found for Ref No: {ref_no}",
            )

        new_status = db.toggle_request_status(ref_no)
        return api_success(
            data=StatusUpdateData(
                ref_no=ref_no,
                status=new_status,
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
    return api_success(data={"record": record, "columns": COLUMNS})


@router.delete("/{ref_no:path}", response_model=ApiResponse[MessageData])
def delete_request(ref_no: str, admin: dict[str, Any] = Depends(require_role("admin"))):
    """
    Deletes a specific user request by Ref No. (Admin only)
    """
    try:
        deleted = db.delete_record_by_ref_no(ref_no)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Request record not found for Ref No: {ref_no}",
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
