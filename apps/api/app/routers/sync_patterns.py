"""HTTP routes for sync & name pattern management and read-only adscript catalog."""

from typing import Any

from fastapi import APIRouter, Depends, Query, status

from ..dependencies import get_current_user, require_role
from ..schemas.common import ApiResponse, MessageData, api_success
from ..schemas.sync_pattern import (
    AdScriptCatalogResponse,
    SyncPatternCreateRequest,
    SyncPatternResponse,
    SyncPatternTestRequest,
    SyncPatternTestResponse,
    SyncPatternUpdateRequest,
)
from ..services import sync_pattern_service

router = APIRouter(prefix="/api/v1/sync-patterns", tags=["sync-patterns"])


@router.get("/adscript-catalog", response_model=ApiResponse[AdScriptCatalogResponse])
async def get_adscript_catalog(
    user: dict[str, Any] = Depends(get_current_user),
):
    return api_success(data=await sync_pattern_service.get_adscript_catalog())


@router.post("/test", response_model=ApiResponse[SyncPatternTestResponse])
async def test_sync_patterns(
    payload: SyncPatternTestRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=await sync_pattern_service.test_patterns(payload))


@router.get("", response_model=ApiResponse[list[SyncPatternResponse]])
@router.get("/", response_model=ApiResponse[list[SyncPatternResponse]])
async def list_sync_patterns(
    pattern_type: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(
        data=await sync_pattern_service.list_patterns(
            pattern_type=pattern_type, is_active=is_active
        )
    )


@router.get("/{pattern_id}", response_model=ApiResponse[SyncPatternResponse])
async def get_sync_pattern(
    pattern_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=await sync_pattern_service.get_pattern(pattern_id))


@router.post(
    "",
    response_model=ApiResponse[SyncPatternResponse],
    status_code=status.HTTP_201_CREATED,
)
@router.post(
    "/",
    response_model=ApiResponse[SyncPatternResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_sync_pattern(
    payload: SyncPatternCreateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    created = await sync_pattern_service.create_pattern(payload, actor=admin)
    return api_success(data=created)


@router.put("/{pattern_id}", response_model=ApiResponse[SyncPatternResponse])
async def update_sync_pattern(
    pattern_id: int,
    payload: SyncPatternUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    updated = await sync_pattern_service.update_pattern(
        pattern_id, payload, actor=admin
    )
    return api_success(data=updated)


@router.delete("/{pattern_id}", response_model=ApiResponse[MessageData])
async def delete_sync_pattern(
    pattern_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    message = await sync_pattern_service.delete_pattern(pattern_id, actor=admin)
    return api_success(data=MessageData(message=message))
