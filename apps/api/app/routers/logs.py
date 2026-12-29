from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..core.exceptions import NotFoundError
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
from ..services import audit_service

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
    items, total, total_pages = audit_service.list_audit_logs(
        page=page,
        limit=limit,
        action=action,
        username=username,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )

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
    try:
        item = audit_service.get_audit_log(log_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.message,
        )
    return api_success(data=item)


@router.delete("", response_model=ApiResponse[MessageData])
@router.delete("/", response_model=ApiResponse[MessageData])
def clear_logs(
    older_than_days: int | None = Query(default=None, ge=1),
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    """
    Clears audit logs (admin only).
    """
    msg = audit_service.clear_audit_logs(older_than_days=older_than_days, actor=admin)
    return api_success(data=MessageData(message=msg))
