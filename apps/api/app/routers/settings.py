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
def get_db_stats(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns database counts and disk storage footprint (Admin only)."""
    return api_success(data=settings_service.get_database_stats())


@router.post("/database/clear-requests", response_model=ApiResponse[MessageData])
def clear_all_requests_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Clears all records in the user_requests table (Admin only, audited)."""
    msg = settings_service.clear_all_requests(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.post("/database/clear-logs", response_model=ApiResponse[MessageData])
def clear_audit_logs_setting(
    payload: ClearLogsRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Clears audit logs, optionally filtered by age (Admin only, audited)."""
    msg = settings_service.clear_audit_logs(
        older_than_days=payload.older_than_days, actor=admin
    )
    return api_success(data=MessageData(message=msg))


@router.post("/database/clear-sync-history", response_model=ApiResponse[MessageData])
def clear_sync_history_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Clears all sync job records from sync_history (Admin only, audited)."""
    msg = settings_service.clear_sync_history(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.post("/database/reset", response_model=ApiResponse[MessageData])
def reset_database_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Resets application data (user_requests, sync_history) (Admin only, audited)."""
    msg = settings_service.reset_database(actor=admin)
    return api_success(data=MessageData(message=msg))


@router.get("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
def get_auto_sync_settings(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns persisted auto-sync schedule and credential status (Admin only)."""
    return api_success(data=settings_service.get_auto_sync_settings())


@router.put("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
def update_auto_sync_settings(
    payload: AutoSyncSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Updates auto-sync schedule and encrypted portal credentials (Admin only)."""
    data = settings_service.update_auto_sync_settings(payload, actor=admin)
    return api_success(data=data)


@router.post("/auto-sync/trigger", status_code=status.HTTP_202_ACCEPTED)
def trigger_auto_sync_now(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Immediately triggers a sync job using the saved auto-sync credentials (Admin only)."""
    return api_success(data=settings_service.trigger_auto_sync_now(actor=admin))


@router.get("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
def get_log_retention_settings(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns persisted log retention limits and auto-cleanup schedule (Admin only)."""
    return api_success(data=settings_service.get_log_retention_settings())


@router.put("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
def update_log_retention_settings(
    payload: LogRetentionSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Updates log retention limits and auto-cleanup schedule (Admin only)."""
    data = settings_service.update_log_retention_settings(payload, actor=admin)
    return api_success(data=data)


@router.post("/log-retention/run", response_model=ApiResponse[LogCleanupResultData])
def run_log_retention_cleanup_now(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Immediately runs log, sync history, and expired session cleanup (Admin only)."""
    return api_success(data=settings_service.run_log_retention_cleanup_now(actor=admin))
