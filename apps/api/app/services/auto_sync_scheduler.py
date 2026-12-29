"""Background scheduler for periodic automatic portal synchronization."""

from .. import database as db
from ..core.config import get_settings
from ..queue.sync_queue import DuplicateAutoJobError
from .base_scheduler import BasePeriodicScheduler, elapsed_seconds_since
from .sync_jobs import job_manager


class AutoSyncScheduler(BasePeriodicScheduler):
    """Runs periodic portal sync jobs according to persisted auto_sync_settings."""

    thread_name = "auto-sync-scheduler"
    notify_payload = "auto_sync"

    def _get_poll_seconds(self) -> float:
        return get_settings().AUTO_SYNC_POLL_SECONDS

    async def tick(self) -> bool:
        """Evaluates auto-sync schedule once; returns True if a job was enqueued."""
        cfg = await db.get_auto_sync_credentials()
        if not cfg or not cfg["enabled"]:
            return False
        if not cfg["portal_username"] or not cfg["portal_password"]:
            return False

        elapsed = elapsed_seconds_since(cfg.get("last_run_at"))
        if elapsed is not None and elapsed < cfg["interval_minutes"] * 60:
            return False

        try:
            job = await job_manager.start(
                scope=cfg["scope"],
                username=cfg["portal_username"],
                password=cfg["portal_password"],
                source="auto",
                triggered_by="auto-sync",
            )
        except DuplicateAutoJobError:
            return False

        await db.mark_auto_sync_last_run()
        await db.record_audit_log(
            action="SYNC_STARTED",
            username="auto-sync",
            role="system",
            target_type="sync_job",
            target_id=job.id,
            details={
                "scope": cfg["scope"],
                "source": "auto",
                "interval_minutes": cfg["interval_minutes"],
            },
            status="success",
        )
        return True


auto_sync_scheduler = AutoSyncScheduler()
