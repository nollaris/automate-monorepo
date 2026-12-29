"""Business logic and audit logging for audit log queries and cleanup."""

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError
from ..schemas import AuditLogItem


async def list_audit_logs(
    *,
    page: int,
    limit: int,
    action: str | None = None,
    username: str | None = None,
    search: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
) -> tuple[list[AuditLogItem], int, int]:
    raw_logs, total = await db.get_audit_logs(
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
    return items, total, total_pages


async def get_audit_log(log_id: int) -> AuditLogItem:
    log = await db.get_audit_log_by_id(log_id)
    if not log:
        raise NotFoundError(f"Audit log not found for ID: {log_id}")
    return AuditLogItem(**log)


async def clear_audit_logs(
    *, older_than_days: int | None, actor: dict[str, Any]
) -> str:
    deleted_count = await db.clear_audit_logs(older_than_days=older_than_days)
    await db.record_audit_log(
        action="DB_CLEAR_LOGS",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="database",
        target_id="audit_logs",
        details={
            "deleted_count": deleted_count,
            "older_than_days": older_than_days,
        },
        status="success",
    )
    return (
        f"Cleared {deleted_count} logs older than {older_than_days} days"
        if older_than_days
        else f"All {deleted_count} audit logs cleared successfully"
    )
