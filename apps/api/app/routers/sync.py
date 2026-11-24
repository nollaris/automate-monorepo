import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from .. import database as db
from ..dependencies import require_role
from ..schemas.common import ApiResponse, api_success
from ..schemas.sync import SyncRequest, SyncScopeItem
from ..services.automate_sync_service import HOSPITAL_SCOPES, AutomateSyncService
from ..services.sync_jobs import JobBusyError, job_manager

router = APIRouter(prefix="/api/v1/sync", tags=["sync"])


@router.get("/scopes", response_model=ApiResponse[list[SyncScopeItem]])
async def get_sync_scopes(
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Returns available hospital scopes for synchronization."""
    scopes_data = [
        {"key": "phyathai", "name": HOSPITAL_SCOPES["phyathai"]["name"]},
        {"key": "paolo", "name": HOSPITAL_SCOPES["paolo"]["name"]},
        {"key": "all", "name": HOSPITAL_SCOPES["all"]["name"]},
    ]
    return api_success(data=scopes_data)


@router.post("/jobs", status_code=status.HTTP_202_ACCEPTED)
async def start_sync_job(
    payload: SyncRequest,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """
    Starts a background sync job and returns immediately. Poll
    GET /api/v1/sync/jobs/{id}. Only one job may run at a time.
    """
    if payload.hospital not in HOSPITAL_SCOPES:
        raise HTTPException(status_code=400, detail="Unknown hospital scope")
    if not payload.username.strip() or not payload.password:
        raise HTTPException(
            status_code=400,
            detail="Portal username and password are required",
        )
    try:
        job = job_manager.start(
            scope=payload.hospital,
            username=payload.username.strip(),
            password=payload.password,
            triggered_by=user.get("username", ""),
        )
        db.record_audit_log(
            action="SYNC_STARTED",
            user_id=user.get("id"),
            username=user.get("username", ""),
            role=user.get("role", ""),
            target_type="sync_job",
            target_id=job.id,
            details={"scope": payload.hospital},
            status="success",
        )
    except JobBusyError as e:
        raise HTTPException(status_code=409, detail=str(e))
    return api_success(data=job.to_dict())


@router.post("/jobs/{job_id}/cancel")
@router.post("/cancel")
async def cancel_sync_job(
    job_id: str | None = None,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Cancels a running sync job."""
    job = job_manager.cancel(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="No active sync job to cancel")
    db.record_audit_log(
        action="SYNC_CANCELLED",
        user_id=user.get("id"),
        username=user.get("username", ""),
        role=user.get("role", ""),
        target_type="sync_job",
        target_id=job.id,
        details=f"User requested cancellation of sync job {job.id}",
        status="success",
    )
    return api_success(data=job.to_dict())


@router.get("/history", response_model=ApiResponse[list[dict[str, Any]]])
async def get_sync_history_list(
    limit: int = 30,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Returns past sync history records from PostgreSQL."""
    history = db.get_sync_history(limit=limit)
    return api_success(data=history)


@router.get("/jobs/current")
async def get_current_sync_job(
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Running job (or the latest finished one); null when nothing has run."""
    job = job_manager.current()
    return api_success(data=job.to_dict() if job else None)


@router.get("/jobs/{job_id}")
async def get_sync_job(
    job_id: str,
    log_offset: int | None = Query(default=None, ge=0),
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Sync job not found")
    return api_success(data=job.to_dict(log_offset=log_offset))


@router.post("/paolo")
async def start_paolo_sync(
    payload: SyncRequest,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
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
