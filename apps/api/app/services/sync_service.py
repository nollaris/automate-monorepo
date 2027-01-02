"""HTTP-independent sync job orchestration and history service."""

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError, ValidationError
from .sync_jobs import job_manager


async def start_sync_job(
    *,
    scope: str = "all",
    username: str,
    password: str,
    actor: dict[str, Any],
) -> dict[str, Any]:
    """Validates sync parameters, starts a background job for all portals, and logs the event."""
    if not username.strip() or not password:
        raise ValidationError("Portal username and password are required")

    effective_scope = "all"
    job = await job_manager.start(
        scope=effective_scope,
        username=username.strip(),
        password=password,
        triggered_by=actor.get("username", ""),
    )
    await db.record_audit_log(
        action="SYNC_STARTED",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", ""),
        target_type="sync_job",
        target_id=job.id,
        details={"scope": effective_scope},
        status="success",
    )
    return job.to_dict()


async def cancel_sync_job(
    job_id: str | None, *, actor: dict[str, Any]
) -> dict[str, Any]:
    """Cancels an active sync job and logs the event."""
    job = await job_manager.cancel(job_id)
    if not job:
        raise NotFoundError("No active sync job to cancel")
    await db.record_audit_log(
        action="SYNC_CANCELLED",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", ""),
        target_type="sync_job",
        target_id=job.id,
        details=f"User requested cancellation of sync job {job.id}",
        status="success",
    )
    return job.to_dict()


async def get_sync_history(limit: int = 30) -> list[dict[str, Any]]:
    return await db.get_sync_history(limit=limit)


async def get_sync_history_item(job_id: str) -> dict[str, Any]:
    item = await db.get_sync_history_item(job_id)
    if not item:
        raise NotFoundError("Sync history record not found")
    return item


async def get_current_sync_job() -> dict[str, Any] | None:
    job = await job_manager.current()
    return job.to_dict() if job else None


async def get_sync_job(job_id: str, *, log_offset: int | None = None) -> dict[str, Any]:
    job = await job_manager.get(job_id, log_offset=log_offset)
    if not job:
        raise NotFoundError("Sync job not found")
    return job.to_dict()


async def get_sync_queue_status() -> dict[str, Any]:
    """Returns queue counts, worker liveness, and current/next job summary."""
    summary = await job_manager.metrics()
    cur = await job_manager.current()
    summary["current_job"] = cur.to_dict() if cur else None
    return summary
