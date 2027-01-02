"""Background scheduler for automatic log, sync history, and expired session cleanup."""

import logging

from .. import database as db
from ..core.config import get_settings
from .base_scheduler import BasePeriodicScheduler, elapsed_seconds_since

logger = logging.getLogger(__name__)


class LogCleanupScheduler(BasePeriodicScheduler):
    """Periodically prunes old logs and expired sessions per log_retention_settings."""

    thread_name = "log-cleanup-scheduler"
    notify_payload = "log_cleanup"

    def _get_poll_seconds(self) -> float:
        return get_settings().LOG_CLEANUP_POLL_SECONDS

    async def tick(self) -> bool:
        """Evaluates retention cleanup schedule once; returns True if cleanup ran."""
        cfg = await db.get_log_retention_settings()
        if not cfg or not cfg["auto_clear_enabled"]:
            return False

        elapsed = elapsed_seconds_since(cfg.get("last_cleared_at"))
        if elapsed is not None and elapsed < int(cfg["clear_interval_hours"]) * 3600:
            return False

        summary = await db.run_log_retention_cleanup()
        if summary.get("total_deleted", 0) > 0:
            await db.record_audit_log(
                action="AUTO_LOG_CLEANUP",
                username="auto-cleanup",
                role="system",
                target_type="database",
                target_id="log_retention",
                details=summary,
                status="success",
            )
        try:
            from .urgent_match_service import purge_expired_passwords_job

            await purge_expired_passwords_job()
        except Exception:
            logger.exception("Expired urgent password purge failed during cleanup tick")
        return True


log_cleanup_scheduler = LogCleanupScheduler()
