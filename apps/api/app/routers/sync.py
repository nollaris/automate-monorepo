import json
from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from ..dependencies import require_role
from ..schemas.common import ApiResponse, api_success
from ..schemas.sync import SyncRequest, SyncScopeItem
from ..services.paolo_sync_service import HOSPITAL_SCOPES, PaoloSyncService

router = APIRouter(prefix="/api/v1/sync", tags=["sync"])


@router.get("/scopes", response_model=ApiResponse[list[SyncScopeItem]])
async def get_sync_scopes(
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """Returns available hospital scopes for synchronization."""
    scopes_data = [
        {"key": "phyathai", "name": HOSPITAL_SCOPES["phyathai"]["name"]},
        {"key": "paolo", "name": HOSPITAL_SCOPES["paolo"]["name"]},
        {"key": "prasit", "name": HOSPITAL_SCOPES["prasit"]["name"]},
        {"key": "all", "name": HOSPITAL_SCOPES["all"]["name"]},
    ]
    return api_success(data=scopes_data)


@router.post("/paolo") 
async def start_paolo_sync(
    payload: SyncRequest,
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    """
    Initiates synchronization from https://automate.paolohospital.com/
    Streams progress updates via Server-Sent Events (SSE).
    """
    service = PaoloSyncService(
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