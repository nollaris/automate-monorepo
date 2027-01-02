"""Domain and audit-logging service for system settings endpoints."""

from typing import Any

from .. import database as db
from ..core.exceptions import ValidationError
from ..schemas import (
    AutoSyncSettingsData,
    AutoSyncSettingsUpdateRequest,
    DatabaseStatsData,
    LogCleanupResultData,
    LogRetentionSettingsData,
    LogRetentionSettingsUpdateRequest,
)
from . import audit_service, request_service
from .auto_sync_scheduler import auto_sync_scheduler
from .log_cleanup_scheduler import log_cleanup_scheduler
from .sync_jobs import job_manager


async def get_database_stats() -> DatabaseStatsData:
    stats = await db.get_database_stats()
    return DatabaseStatsData(**stats)


async def clear_all_requests(*, actor: dict[str, Any]) -> str:
    await request_service.clear_all_request_records(
        actor, details="All request records cleared via Settings"
    )
    return "All user requests cleared successfully from database"


async def clear_audit_logs(
    *, older_than_days: int | None, actor: dict[str, Any]
) -> str:
    return await audit_service.clear_audit_logs(
        older_than_days=older_than_days, actor=actor
    )


async def clear_sync_history(*, actor: dict[str, Any]) -> str:
    deleted = await db.clear_sync_history()
    await db.record_audit_log(
        action="DB_CLEAR_SYNC_HISTORY",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="database",
        target_id="sync_history",
        details=f"Cleared {deleted} sync history entries",
        status="success",
    )
    return f"Cleared {deleted} sync history entries successfully"


async def reset_database(*, actor: dict[str, Any]) -> str:
    await db.clear_all_records()
    await db.clear_sync_history()
    await db.record_audit_log(
        action="DB_RESET",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="database",
        target_id="postgresql",
        details="Full database reset executed via Settings",
        status="success",
    )
    return "Database requests and sync history reset successfully"


async def get_auto_sync_settings() -> AutoSyncSettingsData:
    return AutoSyncSettingsData(**await db.get_auto_sync_settings())


async def update_auto_sync_settings(
    payload: AutoSyncSettingsUpdateRequest, *, actor: dict[str, Any]
) -> AutoSyncSettingsData:
    if not payload.clear_credentials:
        existing = await db.get_auto_sync_settings()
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

    updated = await db.upsert_auto_sync_settings(
        enabled=False if payload.clear_credentials else payload.enabled,
        scope=payload.scope,
        interval_minutes=payload.interval_minutes,
        portal_username="" if payload.clear_credentials else payload.portal_username,
        portal_password=None if payload.clear_credentials else payload.portal_password,
        clear_credentials=payload.clear_credentials,
        updated_by=actor.get("id"),
    )
    await auto_sync_scheduler.notify()

    await db.record_audit_log(
        action="SETTINGS_AUTO_SYNC_UPDATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="settings",
        target_id="auto_sync",
        details={
            "enabled": updated["enabled"],
            "scope": updated["scope"],
            "interval_minutes": updated["interval_minutes"],
            "portal_username": updated["portal_username"],
            "password_updated": bool(payload.portal_password),
            "credentials_cleared": bool(payload.clear_credentials),
        },
        status="success",
    )
    return AutoSyncSettingsData(**updated)


async def trigger_auto_sync_now(*, actor: dict[str, Any]) -> dict[str, Any]:
    cfg = await db.get_auto_sync_credentials()
    if not cfg or not cfg["portal_username"] or not cfg["portal_password"]:
        raise ValidationError(
            "Please save portal username and password before triggering sync"
        )

    job = await job_manager.start(
        scope=cfg["scope"] or "all",
        username=cfg["portal_username"],
        password=cfg["portal_password"],
        source="auto",
        triggered_by=actor.get("username", "admin"),
    )
    await db.mark_auto_sync_last_run()
    await db.record_audit_log(
        action="SYNC_STARTED",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="sync_job",
        target_id=job.id,
        details={
            "scope": cfg["scope"] or "all",
            "source": "auto",
            "manual_trigger": True,
        },
        status="success",
    )
    return job.to_dict()


async def get_log_retention_settings() -> LogRetentionSettingsData:
    return LogRetentionSettingsData(**await db.get_log_retention_settings())


async def update_log_retention_settings(
    payload: LogRetentionSettingsUpdateRequest, *, actor: dict[str, Any]
) -> LogRetentionSettingsData:
    updated = await db.upsert_log_retention_settings(
        auto_clear_enabled=payload.auto_clear_enabled,
        clear_interval_hours=payload.clear_interval_hours,
        audit_retention_days=payload.audit_retention_days,
        audit_max_records=payload.audit_max_records,
        sync_retention_days=payload.sync_retention_days,
        sync_max_records=payload.sync_max_records,
        session_retention_days=payload.session_retention_days,
        updated_by=actor.get("id"),
    )
    await log_cleanup_scheduler.notify()

    await db.record_audit_log(
        action="SETTINGS_LOG_RETENTION_UPDATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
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
    return LogRetentionSettingsData(**updated)


async def run_log_retention_cleanup_now(
    *, actor: dict[str, Any]
) -> LogCleanupResultData:
    summary = await db.run_log_retention_cleanup()
    await db.record_audit_log(
        action="DB_LOG_RETENTION_CLEANUP",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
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
    return LogCleanupResultData(**summary)
