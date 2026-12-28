"""User request HTTP routes (thin adapter over `request_service`)."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query

from .. import database as db
from ..core.rate_limit import data_table_rate_limit
from ..dependencies import get_current_user, require_role
from ..form_parser import COLUMNS
from ..schemas.common import ApiMeta, ApiResponse, MessageData, api_success
from ..schemas.request import (
    AutoAssignResultData,
    CandidatesData,
    RequesterUpdatePayload,
    StatusUpdateData,
)
from ..services import request_service
from ..services.request_service import (  # noqa: F401
    clean_english_name,
    generate_username_candidates,
)

router = APIRouter(prefix="/api/v1/requests", tags=["requests"])


@router.get(
    "",
    response_model=ApiResponse[list[dict[str, Any]]],
    dependencies=[Depends(data_table_rate_limit)],
)
@router.get(
    "/",
    response_model=ApiResponse[list[dict[str, Any]]],
    dependencies=[Depends(data_table_rate_limit)],
)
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
    operator_user_id = (
        int(current_user["id"]) if current_user.get("role") == "operator" else None
    )
    assigned_user_id = (
        None
        if operator_user_id is not None
        else request_service.resolve_assigned_user_id(current_user, assignee)
    )
    paginated = db.get_paginated_records(
        search_query=q or "",
        status_filter=status_filter,
        scope_filter=scope,
        hospital_filter=hospital,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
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


@router.get(
    "/summary",
    response_model=ApiResponse[dict[str, Any]],
    dependencies=[Depends(data_table_rate_limit)],
)
def get_requests_summary(
    q: str | None = Query(default=None),
    status_filter: Literal["all", "pending", "completed"] = Query(
        default="all", alias="status"
    ),
    hospital: str | None = Query(default=None),
    assignee: str | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    Returns aggregate counts (total, completed, pending, entitlement_counts) and top 10 recent records.
    """
    operator_user_id = (
        int(current_user["id"]) if current_user.get("role") == "operator" else None
    )
    assigned_user_id = (
        None
        if operator_user_id is not None
        else request_service.resolve_assigned_user_id(current_user, assignee)
    )
    summary = db.get_requests_summary(
        search_query=q,
        status_filter=status_filter,
        hospital_filter=hospital,
        assigned_user_id=assigned_user_id,
        operator_user_id=operator_user_id,
    )
    return api_success(data=summary)


@router.get(
    "/filters",
    response_model=ApiResponse[dict[str, Any]],
    dependencies=[Depends(data_table_rate_limit)],
)
def get_request_filters(
    current_user: dict[str, Any] = Depends(get_current_user),
):
    """
    Returns available hospital and scope filter options from the database.
    """
    operator_user_id = (
        int(current_user["id"]) if current_user.get("role") == "operator" else None
    )
    return api_success(
        data=db.get_request_filter_options(operator_user_id=operator_user_id)
    )


@router.post("/auto-assign", response_model=ApiResponse[AutoAssignResultData])
def auto_assign_unassigned_requests(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Auto-assigns existing unassigned requests based on user_hospitals mapping. (Admin only)
    """
    assigned_count = request_service.auto_assign_requests(admin)
    return api_success(
        data=AutoAssignResultData(
            assigned_requests=assigned_count,
            message=f"Auto-assigned {assigned_count} unassigned request(s) based on hospital responsibilities",
        )
    )


@router.delete("", response_model=ApiResponse[MessageData])
@router.delete("/", response_model=ApiResponse[MessageData])
def clear_all_requests(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Deletes all user request records in bulk. (Admin only)
    """
    request_service.clear_all_request_records(admin)
    return api_success(
        data=MessageData(
            message="All records in PostgreSQL database cleared successfully"
        )
    )


@router.get("/{ref_no:path}/candidates", response_model=ApiResponse[CandidatesData])
def get_candidates(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    return api_success(
        data=request_service.get_candidates_for_request(ref_no, current_user)
    )


@router.get("/{ref_no:path}/audit-trails")
def get_request_audit_trails(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    """Returns portal Audit Trails synced for a given request Ref No."""
    trails = request_service.get_audit_trails_for_request(ref_no, current_user)
    return api_success(data={"ref_no": ref_no, "audit_trails": trails})


@router.patch("/{ref_no:path}/status", response_model=ApiResponse[StatusUpdateData])
def patch_status(
    ref_no: str,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """
    Toggles the request status between pending and completed and tracks who closed the case.
    """
    data = request_service.update_request_status(ref_no, user)
    return api_success(data=data)


@router.patch("/{ref_no:path}", response_model=ApiResponse[dict[str, Any]])
def patch_request_requester(
    ref_no: str,
    payload: RequesterUpdatePayload,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Updates allowlisted requester fields on a request with RBAC and audit logging."""
    record = request_service.update_requester_info(ref_no, payload, user)
    return api_success(data={"record": record, "columns": COLUMNS})


@router.get("/{ref_no:path}", response_model=ApiResponse[dict[str, Any]])
def get_request_detail(
    ref_no: str, current_user: dict[str, Any] = Depends(get_current_user)
):
    record = request_service.get_authorized_request(ref_no, current_user)
    return api_success(data={"record": record, "columns": COLUMNS})


@router.delete("/{ref_no:path}", response_model=ApiResponse[MessageData])
def delete_request(
    ref_no: str,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Deletes a specific user request by Ref No. (Admin only)
    """
    request_service.delete_request_record(ref_no, admin)
    return api_success(
        data=MessageData(message=f"Deleted record Ref No: {ref_no} successfully")
    )
