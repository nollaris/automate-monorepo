"""Sync HTTP routes (thin adapter over `sync_service` and `AutomateSyncService`)."""

import json
from typing import Any

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse

from ..dependencies import require_role
from ..schemas.common import ApiResponse, api_success
from ..schemas.sync import SyncQueueStatusData, SyncRequest, SyncScopeItem
from ..services import sync_service
from ..services.automate_sync_service import AutomateSyncService

router = APIRouter(prefix="/api/v1/sync", tags=["sync"])


@router.get("/scopes", response_model=ApiResponse[list[SyncScopeItem]])
def get_sync_scopes(
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Returns available hospital scopes for synchronization."""
    return api_success(data=sync_service.list_sync_scopes())


@router.post("/jobs", status_code=status.HTTP_202_ACCEPTED)
def start_sync_job(
    payload: SyncRequest,
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Starts a background sync job and returns immediately. Poll
    GET /api/v1/sync/jobs/{id}. Only one job may run at a time.
    """
    job_data = sync_service.start_sync_job(
        scope=payload.hospital,
        username=payload.username,
        password=payload.password,
        actor=user,
    )
    return api_success(data=job_data)


@router.delete("/jobs/{job_id}/cancel")
@router.delete("/cancel")
def cancel_sync_job(
    job_id: str | None = None,
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Cancels a running sync job."""
    return api_success(data=sync_service.cancel_sync_job(job_id, actor=user))


@router.get("/history", response_model=ApiResponse[list[dict[str, Any]]])
def get_sync_history_list(
    limit: int = 30,
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Returns past sync history records from PostgreSQL."""
    return api_success(data=sync_service.get_sync_history(limit=limit))


@router.get("/history/{job_id}", response_model=ApiResponse[dict[str, Any]])
def get_sync_history_detail(
    job_id: str,
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Returns a single sync history record by ID."""
    return api_success(data=sync_service.get_sync_history_item(job_id))


@router.get("/queue", response_model=ApiResponse[SyncQueueStatusData])
def get_sync_queue_status(
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Returns sync queue counts, worker liveness, and current job."""
    return api_success(data=SyncQueueStatusData(**sync_service.get_sync_queue_status()))


@router.get("/jobs/current")
def get_current_sync_job(
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """Running job (or the latest finished one); null when nothing has run."""
    return api_success(data=sync_service.get_current_sync_job())


@router.get("/jobs/{job_id}")
def get_sync_job(
    job_id: str,
    log_offset: int | None = Query(default=None, ge=0),
    user: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=sync_service.get_sync_job(job_id, log_offset=log_offset))


@router.post("/paolo")
async def start_paolo_sync(
    payload: SyncRequest,
    user: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Initiates synchronization from https://automate.paolohospital.com/
    Streams progress updates via Server-Sent Events (SSE).
    """
    service = AutomateSyncService(
        username=payload.username,
        password=payload.password,
        hospital_scope=payload.hospital,
    )

    async def event_generator():
        try:
            async for event in service.run_sync_stream():
                payload_str = json.dumps(event, ensure_ascii=False)
                yield f"data: {payload_str}\n\n"
        except Exception as e:
            err_payload = json.dumps(
                {
                    "step": "error",
                    "progress": 0,
                    "message": f"Server stream error: {str(e)}",
                    "error": str(e),
                },
                ensure_ascii=False,
            )
            yield f"data: {err_payload}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "Content-Type": "text/event-stream; charset=utf-8",
        },
    )
