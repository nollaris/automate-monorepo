"""Background scheduler for automatic log, sync history, and expired session cleanup."""

import logging
import threading
from datetime import UTC, datetime

from .. import database as db
from ..core.config import get_settings
from ..db.connection import get_db_connection

logger = logging.getLogger(__name__)


class LogCleanupScheduler:
    """Periodically prunes old logs and expired sessions per log_retention_settings."""

    def __init__(self) -> None:
        self._stop_event = threading.Event()
        self._wake_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()

    def start(self) -> None:
        with self._lock:
            if self._thread is not None and self._thread.is_alive():
                return
            self._stop_event.clear()
            self._wake_event.clear()
            self._thread = threading.Thread(
                target=self._run_loop,
                daemon=True,
                name="log-cleanup-scheduler",
            )
            self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        self._wake_event.set()
        with self._lock:
            thread = self._thread
            self._thread = None
        if thread is not None and thread.is_alive():
            thread.join(timeout=3.0)

    def wake_local(self) -> None:
        """Wakes the local scheduler thread without emitting a DB notification."""
        self._wake_event.set()

    def notify(self) -> None:
        """Wakes local and worker-process schedulers after retention settings change."""
        self._wake_event.set()
        try:
            conn = get_db_connection()
            try:
                conn.execute("NOTIFY settings_updated, 'log_cleanup'")
                conn.commit()
            finally:
                conn.close()
        except Exception:
            logger.debug("Best-effort NOTIFY settings_updated failed", exc_info=True)

    def _run_loop(self) -> None:
        poll_seconds = get_settings().LOG_CLEANUP_POLL_SECONDS
        while not self._stop_event.is_set():
            try:
                self.tick()
            except Exception:
                logger.exception("Log cleanup scheduler tick failed")
            self._wake_event.wait(timeout=poll_seconds)
            self._wake_event.clear()

    def tick(self) -> bool:
        """Evaluates retention cleanup schedule once; returns True if cleanup ran."""
        cfg = db.get_log_retention_settings()
        if not cfg or not cfg["auto_clear_enabled"]:
            return False

        last_cleared_raw = cfg.get("last_cleared_at")
        if last_cleared_raw:
            try:
                last_cleared = (
                    last_cleared_raw
                    if isinstance(last_cleared_raw, datetime)
                    else datetime.fromisoformat(str(last_cleared_raw))
                )
                if last_cleared.tzinfo is None:
                    last_cleared = last_cleared.replace(tzinfo=UTC)
                elapsed = (datetime.now(UTC) - last_cleared).total_seconds()
                if elapsed < int(cfg["clear_interval_hours"]) * 3600:
                    return False
            except ValueError:
                pass

        summary = db.run_log_retention_cleanup()
        if summary.get("total_deleted", 0) > 0:
            db.record_audit_log(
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

            purge_expired_passwords_job()
        except Exception:
            logger.exception("Expired urgent password purge failed during cleanup tick")
        return True


log_cleanup_scheduler = LogCleanupScheduler()
