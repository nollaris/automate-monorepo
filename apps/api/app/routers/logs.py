from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from .. import database as db
from ..core.rate_limit import data_table_rate_limit
from ..dependencies import require_role
from ..schemas import (
    ApiMeta,
    ApiResponse,
    AuditLogItem,
    AuditLogListData,
    MessageData,
    api_success,
)

router = APIRouter(prefix="/api/v1/logs", tags=["Audit Logs"])


@router.get(
    "",
    response_model=ApiResponse[AuditLogListData],
    dependencies=[Depends(data_table_rate_limit)],
)
@router.get(
    "/",
    response_model=ApiResponse[AuditLogListData],
    dependencies=[Depends(data_table_rate_limit)],
)
def list_audit_logs(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    action: str | None = Query(default=None),
    username: str | None = Query(default=None),
    search: str | None = Query(default=None),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    user: dict[str, Any] = Depends(require_role("admin", "audit")),
):
    """
    Returns paginated audit log events.
    Accessible to users with role 'admin' or 'audit'.
    """
    raw_logs, total = db.get_audit_logs(
        page=page,
        limit=limit,
        action=action,
        username=username,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )

    items = [AuditLogItem(**log) for log in raw_logs]
    total_pages = max(1, (total + limit - 1) // limit) if total > 0 else 1

    return api_success(
        data=AuditLogListData(logs=items),
        meta=ApiMeta(
            page=page,
            limit=limit,
            total=total,
            total_pages=total_pages,
        ),
    )


@router.get("/{log_id}", response_model=ApiResponse[AuditLogItem])
def get_audit_log(
    log_id: int,
    user: dict[str, Any] = Depends(require_role("admin", "audit")),
):
    """
    Returns a single audit log event by ID.
    Accessible to users with role 'admin' or 'audit'.
    """
    log = db.get_audit_log_by_id(log_id)
    if not log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"ไม่พบบันทึกการใช้งานรหัส {log_id}",
        )
    return api_success(data=AuditLogItem(**log))


@router.delete("", response_model=ApiResponse[MessageData])
@router.delete("/", response_model=ApiResponse[MessageData])
def clear_logs(
    older_than_days: int | None = Query(default=None, ge=1),
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears audit logs (admin only).
    """
    deleted_count = db.clear_audit_logs(older_than_days=older_than_days)

    db.record_audit_log(
        action="DB_CLEAR_LOGS",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="database",
        target_id="audit_logs",
        details={
            "deleted_count": deleted_count,
            "older_than_days": older_than_days,
        },
        status="success",
    )

    msg = (
        f"ล้างบันทึกที่เก่ากว่า {older_than_days} วัน จำนวน {deleted_count} รายการแล้ว"
        if older_than_days
        else f"ล้างบันทึกการใช้งานทั้งหมด {deleted_count} รายการแล้ว"
    )
    return api_success(data=MessageData(message=msg))
