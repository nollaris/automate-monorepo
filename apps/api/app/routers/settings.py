from typing import Any

from fastapi import APIRouter, Depends, Request

from .. import database as db
from ..dependencies import require_role
from ..schemas import (
    ApiResponse,
    ClearLogsRequest,
    DatabaseStatsData,
    MessageData,
    api_success,
)

router = APIRouter(prefix="/api/v1/settings", tags=["System Settings"])


@router.get("/database/stats", response_model=ApiResponse[DatabaseStatsData])
def get_db_stats(admin: dict[str, Any] = Depends(require_role("admin"))):
    """Returns database counts and disk storage footprint (Admin only)."""
    stats = db.get_database_stats()
    return api_success(data=DatabaseStatsData(**stats))


@router.post("/database/clear-requests", response_model=ApiResponse[MessageData])
def clear_all_requests_setting(
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears all records in the user_requests table.
    Admin only, audited.
    """
    client_ip = request.client.host if request.client else ""
    db.clear_all_records()

    db.record_audit_log(
        action="DB_CLEAR_REQUESTS",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="user_requests",
        details="All request records cleared via Settings",
        ip_address=client_ip,
        status="success",
    )

    return api_success(
        data=MessageData(message="All user requests cleared successfully from database")
    )


@router.post("/database/clear-logs", response_model=ApiResponse[MessageData])
def clear_audit_logs_setting(
    payload: ClearLogsRequest,
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears audit logs, optionally filtered by age.
    Admin only, audited.
    """
    client_ip = request.client.host if request.client else ""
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
        ip_address=client_ip,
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
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears all sync job records from sync_history.
    Admin only, audited.
    """
    client_ip = request.client.host if request.client else ""
    deleted = db.clear_sync_history()

    db.record_audit_log(
        action="DB_CLEAR_SYNC_HISTORY",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="sync_history",
        details=f"Cleared {deleted} sync history entries",
        ip_address=client_ip,
        status="success",
    )

    return api_success(
        data=MessageData(message=f"Cleared {deleted} sync history entries successfully")
    )


@router.post("/database/reset", response_model=ApiResponse[MessageData])
def reset_database_setting(
    request: Request,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Resets application data (user_requests, sync_history).
    Admin only, audited.
    """
    client_ip = request.client.host if request.client else ""
    db.clear_all_records()
    db.clear_sync_history()

    db.record_audit_log(
        action="DB_RESET",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="automate.db",
        details="Full database reset executed via Settings",
        ip_address=client_ip,
        status="success",
    )

    return api_success(
        data=MessageData(
            message="Database requests and sync history reset successfully"
        )
    )
