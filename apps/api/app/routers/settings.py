"""System settings HTTP routes (thin adapter over `settings_service`)."""

from typing import Any

from fastapi import APIRouter, Depends, status

from ..dependencies import require_role
from ..schemas import (
    ApiResponse,
    AutoSyncSettingsData,
    AutoSyncSettingsUpdateRequest,
    ClearLogsRequest,
    DatabaseStatsData,
    LogCleanupResultData,
    LogRetentionSettingsData,
    LogRetentionSettingsUpdateRequest,
    MessageData,
    api_success,
)
from ..services import settings_service

router = APIRouter(prefix="/api/v1/settings", tags=["System Settings"])


@router.get("/database/stats", response_model=ApiResponse[DatabaseStatsData])
async def get_db_stats(admin: dict[str, Any] = Depends(require_role("admin"))):
    return api_success(data=await settings_service.get_database_stats())


@router.post("/database/clear-requests", response_model=ApiResponse[MessageData])
async def clear_all_requests_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    msg = await settings_service.clear_all_requests(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.post("/database/clear-logs", response_model=ApiResponse[MessageData])
async def clear_audit_logs_setting(
    payload: ClearLogsRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    msg = await settings_service.clear_audit_logs(
        older_than_days=payload.older_than_days, actor=admin
    )
    return api_success(data=MessageData(message=msg))


@router.post("/database/clear-sync-history", response_model=ApiResponse[MessageData])
async def clear_sync_history_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    msg = await settings_service.clear_sync_history(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.post("/database/reset", response_model=ApiResponse[MessageData])
async def reset_database_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    msg = await settings_service.reset_database(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.get("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
async def get_auto_sync_settings(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=await settings_service.get_auto_sync_settings())


@router.put("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
async def update_auto_sync_settings(
    payload: AutoSyncSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    data = await settings_service.update_auto_sync_settings(payload, actor=admin)
    return api_success(data=data)


@router.post("/auto-sync/trigger", status_code=status.HTTP_202_ACCEPTED)
async def trigger_auto_sync_now(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=await settings_service.trigger_auto_sync_now(actor=admin))


@router.get("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
async def get_log_retention_settings(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=await settings_service.get_log_retention_settings())


@router.put("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
async def update_log_retention_settings(
    payload: LogRetentionSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    data = await settings_service.update_log_retention_settings(payload, actor=admin)
    return api_success(data=data)


@router.post("/log-retention/run", response_model=ApiResponse[LogCleanupResultData])
async def run_log_retention_cleanup_now(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(
        data=await settings_service.run_log_retention_cleanup_now(actor=admin)
    )
