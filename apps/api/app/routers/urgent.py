"""Urgent requests REST API routes (thin adapter over `urgent_service`)."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile
from fastapi.responses import FileResponse

from ..core.rate_limit import (
    data_table_rate_limit,
    upload_rate_limit,
    urgent_password_rate_limit,
)
from ..dependencies import get_current_user, require_role
from ..schemas.common import ApiMeta, ApiResponse, MessageData, api_success
from ..schemas.urgent import (
    UrgentCreatePayload,
    UrgentMatchActionPayload,
    UrgentMatchRunResult,
    UrgentPasswordRevealData,
    UrgentPasswordSetPayload,
    UrgentPdfParseResult,
    UrgentRefCheckResult,
    UrgentRequestItem,
    UrgentStatusUpdatePayload,
    UrgentUpdatePayload,
)
from ..services import urgent_match_service, urgent_service

router = APIRouter(prefix="/api/v1/urgent", tags=["urgent"])


@router.post(
    "/parse-pdf",
    response_model=ApiResponse[UrgentPdfParseResult],
    dependencies=[Depends(upload_rate_limit)],
)
async def parse_urgent_pdf(
    pdf_file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    data = await urgent_service.parse_pdf_draft(
        pdf_file.file, pdf_file.filename, current_user
    )
    return api_success(data=UrgentPdfParseResult(**data))


@router.get(
    "",
    response_model=ApiResponse[list[UrgentRequestItem]],
    dependencies=[Depends(data_table_rate_limit)],
)
@router.get(
    "/",
    response_model=ApiResponse[list[UrgentRequestItem]],
    dependencies=[Depends(data_table_rate_limit)],
)
async def list_urgent_requests(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=200),
    q: str = Query(default=""),
    status_filter: Literal[
        "all", "pending", "in_progress", "completed", "cancelled"
    ] = Query(default="all", alias="status"),
    match_status: Literal["all", "unmatched", "needs_review", "matched"] = Query(
        default="all"
    ),
    hospital: str | None = Query(default=None),
    assignee: str | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    paginated = await urgent_service.list_urgent(
        current_user,
        q=q,
        status=status_filter,
        match_status=match_status,
        hospital=hospital,
        assignee=assignee,
        page=page,
        limit=limit,
    )
    meta = ApiMeta(
        page=paginated["page"],
        limit=paginated["limit"],
        total=paginated["total"],
        total_pages=paginated["total_pages"],
    )
    return api_success(
        data=[UrgentRequestItem(**r) for r in paginated["records"]],
        meta=meta,
    )


@router.post(
    "",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(upload_rate_limit)],
)
@router.post(
    "/",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(upload_rate_limit)],
)
async def create_urgent_request(
    payload: UrgentCreatePayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    raw_password = (
        payload.password.get_secret_value() if payload.password is not None else None
    )
    item = await urgent_service.create_urgent(
        payload.model_dump(exclude={"password"}),
        current_user,
        initial_password=raw_password,
    )
    return api_success(data=UrgentRequestItem(**item))


@router.post(
    "/match/run",
    response_model=ApiResponse[UrgentMatchRunResult],
)
async def run_urgent_matching(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    stats = await urgent_match_service.run_post_sync_matching(
        triggered_by=str(admin.get("username", "admin")),
        user_id=admin.get("id"),
        role="admin",
    )
    return api_success(data=UrgentMatchRunResult(**stats))


@router.get(
    "/check-ref",
    response_model=ApiResponse[UrgentRefCheckResult],
    dependencies=[Depends(data_table_rate_limit)],
)
async def check_urgent_ref_no(
    ref_no: str = Query(default="", max_length=120),
    exclude_urgent_id: int | None = Query(default=None, ge=1),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    data = await urgent_service.check_ref_no(
        ref_no, exclude_urgent_id=exclude_urgent_id
    )
    return api_success(data=UrgentRefCheckResult(**data))


@router.delete(
    "/{urgent_id}",
    response_model=ApiResponse[MessageData],
)
async def delete_urgent_request(
    urgent_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    deleted = await urgent_service.delete_urgent(urgent_id, admin)
    return api_success(
        data=MessageData(
            message=f"Deleted urgent request {deleted['urgent_code']} successfully"
        )
    )


@router.get(
    "/{urgent_id}",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(data_table_rate_limit)],
)
async def get_urgent_request(
    urgent_id: int,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    item = await urgent_service.get_urgent(urgent_id, current_user)
    return api_success(data=UrgentRequestItem(**item))


@router.patch(
    "/{urgent_id}",
    response_model=ApiResponse[UrgentRequestItem],
)
async def update_urgent_request(
    urgent_id: int,
    payload: UrgentUpdatePayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.update_urgent(
        urgent_id, payload.model_dump(exclude_unset=True), current_user
    )
    return api_success(data=UrgentRequestItem(**item))


@router.patch(
    "/{urgent_id}/status",
    response_model=ApiResponse[UrgentRequestItem],
)
async def update_urgent_status(
    urgent_id: int,
    payload: UrgentStatusUpdatePayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.change_status(urgent_id, payload.status, current_user)
    return api_success(data=UrgentRequestItem(**item))


@router.post(
    "/{urgent_id}/pdf",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(upload_rate_limit)],
)
async def upload_urgent_pdf(
    urgent_id: int,
    pdf_file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.upload_pdf_for_urgent(
        urgent_id, pdf_file.file, pdf_file.filename, current_user
    )
    return api_success(data=UrgentRequestItem(**item))


@router.get("/{urgent_id}/pdf")
async def download_urgent_pdf(
    urgent_id: int,
    disposition: Literal["inline", "attachment"] = Query(default="attachment"),
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    path, filename = await urgent_service.get_pdf_for_download(
        urgent_id, current_user, disposition=disposition
    )
    return FileResponse(
        path=path,
        media_type="application/pdf",
        filename=filename,
        content_disposition_type=disposition,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.put(
    "/{urgent_id}/password",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(urgent_password_rate_limit)],
)
async def set_urgent_password(
    urgent_id: int,
    payload: UrgentPasswordSetPayload,
    response: Response,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    response.headers["Cache-Control"] = "no-store"
    item = await urgent_service.set_password(
        urgent_id,
        payload.password.get_secret_value(),
        current_user,
        retention_days=payload.retention_days,
    )
    return api_success(data=UrgentRequestItem(**item))


@router.post(
    "/{urgent_id}/password/reveal",
    response_model=ApiResponse[UrgentPasswordRevealData],
    dependencies=[Depends(urgent_password_rate_limit)],
)
async def reveal_urgent_password(
    urgent_id: int,
    response: Response,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    response.headers["Cache-Control"] = "no-store"
    data = await urgent_service.reveal_password(urgent_id, current_user, purpose="view")
    return api_success(data=UrgentPasswordRevealData(**data))


@router.post(
    "/{urgent_id}/password/copy",
    response_model=ApiResponse[UrgentPasswordRevealData],
    dependencies=[Depends(urgent_password_rate_limit)],
)
async def copy_urgent_password(
    urgent_id: int,
    response: Response,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    response.headers["Cache-Control"] = "no-store"
    data = await urgent_service.reveal_password(urgent_id, current_user, purpose="copy")
    return api_success(data=UrgentPasswordRevealData(**data))


@router.delete(
    "/{urgent_id}/password",
    response_model=ApiResponse[UrgentRequestItem],
    dependencies=[Depends(urgent_password_rate_limit)],
)
async def delete_urgent_password(
    urgent_id: int,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.delete_password(urgent_id, current_user)
    return api_success(data=UrgentRequestItem(**item))


@router.post(
    "/{urgent_id}/match/confirm",
    response_model=ApiResponse[UrgentRequestItem],
)
async def confirm_urgent_match(
    urgent_id: int,
    payload: UrgentMatchActionPayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.confirm_match(
        urgent_id, payload.request_id, current_user
    )
    return api_success(data=UrgentRequestItem(**item))


@router.post(
    "/{urgent_id}/match/reject",
    response_model=ApiResponse[UrgentRequestItem],
)
async def reject_urgent_match(
    urgent_id: int,
    payload: UrgentMatchActionPayload,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.reject_match(
        urgent_id, payload.request_id, current_user
    )
    return api_success(data=UrgentRequestItem(**item))


@router.delete(
    "/{urgent_id}/match",
    response_model=ApiResponse[UrgentRequestItem],
)
async def unlink_urgent_match(
    urgent_id: int,
    current_user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    item = await urgent_service.unlink_match(urgent_id, current_user)
    return api_success(data=UrgentRequestItem(**item))
