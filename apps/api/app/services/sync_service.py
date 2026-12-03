"""HTTP-independent sync job orchestration and history service."""

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError, ValidationError
from .automate_sync_service import HOSPITAL_SCOPES
from .sync_jobs import job_manager


def list_sync_scopes() -> list[dict[str, str]]:
    """Returns available hospital scopes for synchronization."""
    return [
        {"key": "phyathai", "name": HOSPITAL_SCOPES["phyathai"]["name"]},
        {"key": "paolo", "name": HOSPITAL_SCOPES["paolo"]["name"]},
        {"key": "all", "name": HOSPITAL_SCOPES["all"]["name"]},
    ]


def start_sync_job(
    *,
    scope: str,
    username: str,
    password: str,
    actor: dict[str, Any],
) -> dict[str, Any]:
    """Validates sync parameters, starts a background job, and logs the event."""
    if scope not in HOSPITAL_SCOPES:
        raise ValidationError("Unknown hospital scope")
    if not username.strip() or not password:
        raise ValidationError("Portal username and password are required")

    job = job_manager.start(
        scope=scope,
        username=username.strip(),
        password=password,
        triggered_by=actor.get("username", ""),
    )
    db.record_audit_log(
        action="SYNC_STARTED",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", ""),
        target_type="sync_job",
        target_id=job.id,
        details={"scope": scope},
        status="success",
    )
    return job.to_dict()


def cancel_sync_job(job_id: str | None, *, actor: dict[str, Any]) -> dict[str, Any]:
    """Cancels an active sync job and logs the event."""
    job = job_manager.cancel(job_id)
    if not job:
        raise NotFoundError("No active sync job to cancel")
    db.record_audit_log(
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


def get_sync_history(limit: int = 30) -> list[dict[str, Any]]:
    return db.get_sync_history(limit=limit)


def get_sync_history_item(job_id: str) -> dict[str, Any]:
    item = db.get_sync_history_item(job_id)
    if not item:
        raise NotFoundError("Sync history record not found")
    return item


def get_current_sync_job() -> dict[str, Any] | None:
    job = job_manager.current()
    return job.to_dict() if job else None


def get_sync_job(job_id: str, *, log_offset: int | None = None) -> dict[str, Any]:
    job = job_manager.get(job_id, log_offset=log_offset)
    if not job:
        raise NotFoundError("Sync job not found")
    return job.to_dict(log_offset=log_offset)


def get_sync_queue_status() -> dict[str, Any]:
    """Returns queue counts, worker liveness, and current/next job summary."""
    summary = job_manager.metrics()
    cur = job_manager.current()
    summary["current_job"] = cur.to_dict() if cur else None
    return summary
