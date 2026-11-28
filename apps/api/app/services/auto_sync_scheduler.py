"""Background scheduler for periodic automatic portal synchronization."""

import logging
import threading
from datetime import UTC, datetime

from .. import database as db
from .sync_jobs import JobBusyError, SyncJobStatus, job_manager

logger = logging.getLogger(__name__)

_POLL_INTERVAL_SECONDS = 30.0


class AutoSyncScheduler:
    """Runs periodic portal sync jobs according to persisted auto_sync_settings."""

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
                name="auto-sync-scheduler",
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

    def notify(self) -> None:
        """Wakes the scheduler immediately after settings are updated."""
        self._wake_event.set()

    def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                self.tick()
            except Exception:
                logger.exception("Auto-sync scheduler tick failed")
            self._wake_event.wait(timeout=_POLL_INTERVAL_SECONDS)
            self._wake_event.clear()

    def tick(self) -> bool:
        """Evaluates auto-sync schedule once; returns True if a job was started."""
        cfg = db.get_auto_sync_credentials()
        if not cfg or not cfg["enabled"]:
            return False
        if not cfg["portal_username"] or not cfg["portal_password"]:
            return False

        current = job_manager.current()
        if current and current.status == SyncJobStatus.RUNNING:
            return False

        last_run_raw = cfg.get("last_run_at")
        if last_run_raw:
            try:
                last_run = datetime.fromisoformat(str(last_run_raw))
                if last_run.tzinfo is None:
                    last_run = last_run.replace(tzinfo=UTC)
                elapsed = (datetime.now(UTC) - last_run).total_seconds()
                if elapsed < cfg["interval_minutes"] * 60:
                    return False
            except ValueError:
                pass

        try:
            job = job_manager.start(
                scope=cfg["scope"],
                username=cfg["portal_username"],
                password=cfg["portal_password"],
                source="auto",
                triggered_by="auto-sync",
            )
            db.mark_auto_sync_last_run()
            db.record_audit_log(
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
        except JobBusyError:
            return False


auto_sync_scheduler = AutoSyncScheduler()
