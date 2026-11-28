from typing import Any

from fastapi import APIRouter, Depends, status

from .. import database as db
from ..core.exceptions import ValidationError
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
from ..services.auto_sync_scheduler import auto_sync_scheduler
from ..services.log_cleanup_scheduler import log_cleanup_scheduler
from ..services.sync_jobs import job_manager

router = APIRouter(prefix="/api/v1/settings", tags=["System Settings"])


@router.get("/database/stats", response_model=ApiResponse[DatabaseStatsData])
def get_db_stats(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns database counts and disk storage footprint (Admin only)."""
    stats = db.get_database_stats()
    return api_success(data=DatabaseStatsData(**stats))


@router.post("/database/clear-requests", response_model=ApiResponse[MessageData])
def clear_all_requests_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears all records in the user_requests table.
    Admin only, audited.
    """
    db.clear_all_records()

    db.record_audit_log(
        action="DB_CLEAR_REQUESTS",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="user_requests",
        details="All request records cleared via Settings",
        status="success",
    )

    return api_success(
        data=MessageData(message="All user requests cleared successfully from database")
    )


@router.post("/database/clear-logs", response_model=ApiResponse[MessageData])
def clear_audit_logs_setting(
    payload: ClearLogsRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears audit logs, optionally filtered by age.
    Admin only, audited.
    """
    deleted = db.clear_audit_logs(older_than_days=payload.older_than_days)

    db.record_audit_log(
        action="DB_CLEAR_LOGS",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="audit_logs",
        details={
            "deleted_count": deleted,
            "older_than_days": payload.older_than_days,
        },
        status="success",
    )

    msg = (
        f"Cleared {deleted} logs older than {payload.older_than_days} days"
        if payload.older_than_days
        else f"All {deleted} audit logs cleared successfully"
    )
    return api_success(data=MessageData(message=msg))


@router.post("/database/clear-sync-history", response_model=ApiResponse[MessageData])
def clear_sync_history_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears all sync job records from sync_history.
    Admin only, audited.
    """
    deleted = db.clear_sync_history()

    db.record_audit_log(
        action="DB_CLEAR_SYNC_HISTORY",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="sync_history",
        details=f"Cleared {deleted} sync history entries",
        status="success",
    )

    return api_success(
        data=MessageData(message=f"Cleared {deleted} sync history entries successfully")
    )


@router.post("/database/reset", response_model=ApiResponse[MessageData])
def reset_database_setting(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Resets application data (user_requests, sync_history).
    Admin only, audited.
    """
    db.clear_all_records()
    db.clear_sync_history()

    db.record_audit_log(
        action="DB_RESET",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="postgresql",
        details="Full database reset executed via Settings",
        status="success",
    )

    return api_success(
        data=MessageData(
            message="Database requests and sync history reset successfully"
        )
    )


@router.get("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
def get_auto_sync_settings(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns persisted auto-sync schedule and credential status (Admin only)."""
    data = db.get_auto_sync_settings()
    return api_success(data=AutoSyncSettingsData(**data))


@router.put("/auto-sync", response_model=ApiResponse[AutoSyncSettingsData])
def update_auto_sync_settings(
    payload: AutoSyncSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Updates auto-sync schedule and encrypted portal credentials (Admin only)."""
    existing = db.get_auto_sync_settings()
    has_effective_password = bool(
        (payload.portal_password is not None and payload.portal_password != "")
        or existing["has_password"]
    )
    if payload.enabled:
        if not payload.portal_username.strip():
            raise ValidationError(
                "Portal username is required when auto-sync is enabled"
            )
        if not has_effective_password:
            raise ValidationError(
                "Portal password is required when auto-sync is enabled"
            )

    updated = db.upsert_auto_sync_settings(
        enabled=payload.enabled,
        scope=payload.scope,
        interval_minutes=payload.interval_minutes,
        portal_username=payload.portal_username,
        portal_password=payload.portal_password,
        updated_by=admin.get("id"),
    )
    auto_sync_scheduler.notify()

    db.record_audit_log(
        action="SETTINGS_AUTO_SYNC_UPDATE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="settings",
        target_id="auto_sync",
        details={
            "enabled": updated["enabled"],
            "scope": updated["scope"],
            "interval_minutes": updated["interval_minutes"],
            "portal_username": updated["portal_username"],
            "password_updated": bool(payload.portal_password),
        },
        status="success",
    )
    return api_success(data=AutoSyncSettingsData(**updated))


@router.post("/auto-sync/trigger", status_code=status.HTTP_202_ACCEPTED)
def trigger_auto_sync_now(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Immediately triggers a sync job using the saved auto-sync credentials (Admin only)."""
    cfg = db.get_auto_sync_credentials()
    if not cfg or not cfg["portal_username"] or not cfg["portal_password"]:
        raise ValidationError(
            "Please save portal username and password before triggering sync"
        )

    job = job_manager.start(
        scope=cfg["scope"] or "all",
        username=cfg["portal_username"],
        password=cfg["portal_password"],
        source="auto",
        triggered_by=admin.get("username", "admin"),
    )
    db.mark_auto_sync_last_run()
    db.record_audit_log(
        action="SYNC_STARTED",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="sync_job",
        target_id=job.id,
        details={
            "scope": cfg["scope"] or "all",
            "source": "auto",
            "manual_trigger": True,
        },
        status="success",
    )
    return api_success(data=job.to_dict())


@router.get("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
def get_log_retention_settings(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns persisted log retention limits and auto-cleanup schedule (Admin only)."""
    data = db.get_log_retention_settings()
    return api_success(data=LogRetentionSettingsData(**data))


@router.put("/log-retention", response_model=ApiResponse[LogRetentionSettingsData])
def update_log_retention_settings(
    payload: LogRetentionSettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Updates log retention limits and auto-cleanup schedule (Admin only)."""
    updated = db.upsert_log_retention_settings(
        auto_clear_enabled=payload.auto_clear_enabled,
        clear_interval_hours=payload.clear_interval_hours,
        audit_retention_days=payload.audit_retention_days,
        audit_max_records=payload.audit_max_records,
        sync_retention_days=payload.sync_retention_days,
        sync_max_records=payload.sync_max_records,
        session_retention_days=payload.session_retention_days,
        updated_by=admin.get("id"),
    )
    log_cleanup_scheduler.notify()

    db.record_audit_log(
        action="SETTINGS_LOG_RETENTION_UPDATE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="settings",
        target_id="log_retention",
        details={
            "auto_clear_enabled": updated["auto_clear_enabled"],
            "clear_interval_hours": updated["clear_interval_hours"],
            "audit_retention_days": updated["audit_retention_days"],
            "audit_max_records": updated["audit_max_records"],
            "sync_retention_days": updated["sync_retention_days"],
            "sync_max_records": updated["sync_max_records"],
            "session_retention_days": updated["session_retention_days"],
        },
        status="success",
    )
    return api_success(data=LogRetentionSettingsData(**updated))


@router.post("/log-retention/run", response_model=ApiResponse[LogCleanupResultData])
def run_log_retention_cleanup_now(
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """Immediately runs log, sync history, and expired session cleanup (Admin only)."""
    summary = db.run_log_retention_cleanup()

    db.record_audit_log(
        action="DB_LOG_RETENTION_CLEANUP",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="log_retention",
        details={
            "audit_deleted": summary["audit_deleted"],
            "sync_deleted": summary["sync_deleted"],
            "sessions_deleted": summary["sessions_deleted"],
            "refresh_tokens_deleted": summary["refresh_tokens_deleted"],
            "total_deleted": summary["total_deleted"],
        },
        status="success",
    )
    return api_success(data=LogCleanupResultData(**summary))
