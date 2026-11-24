"""
Background sync jobs.

The browser never holds a long-lived connection: it starts a job (returns instantly)
and polls its state. This avoids proxy buffering/timeouts (Next.js gzips and cuts
streams at ~30s) and lets a sync keep running if the user closes the dialog.

Only ONE job runs at a time so we never hit Cloudflare with parallel sessions.
"""

import logging
import queue
import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import Any

from .. import database as db
from ..core.exceptions import ConflictError
from .automate_sync_service import AutomateSyncService

logger = logging.getLogger(__name__)

MAX_LOG_LINES = 300
MAX_JOBS_KEPT = 20
MAX_EVENT_QUEUE_SIZE = 512


class SyncJobStatus(StrEnum):
    """Explicit lifecycle states for a background sync job."""

    RUNNING = "running"
    COMPLETED = "completed"
    ERROR = "error"
    CANCELLED = "cancelled"


class JobBusyError(ConflictError, RuntimeError):
    """Raised when a sync job is already running."""


@dataclass
class SyncJob:
    id: str
    scope: str
    source: str = "manual"  # manual | auto
    status: SyncJobStatus = SyncJobStatus.RUNNING
    step: str = "queued"
    progress: int = 0
    message: str = "Initializing..."
    logs: list[str] = field(default_factory=list)
    log_total: int = 0
    result: dict[str, Any] | None = None
    error: str | None = None
    triggered_by: str = ""
    created_at: float = field(default_factory=time.time)
    finished_at: float | None = None

    def append_log(self, line: str) -> None:
        self.logs.append(line)
        self.log_total += 1
        if len(self.logs) > MAX_LOG_LINES:
            del self.logs[: len(self.logs) - MAX_LOG_LINES]

    def to_dict(
        self, tail: int = MAX_LOG_LINES, log_offset: int | None = None
    ) -> dict[str, Any]:
        # NB: credentials are never stored on the job, so they can't leak here.
        if log_offset is None:
            logs_slice = self.logs[-tail:]
        else:
            trimmed_count = max(0, self.log_total - len(self.logs))
            start_idx = max(0, log_offset - trimmed_count)
            logs_slice = self.logs[start_idx:]

        return {
            "id": self.id,
            "scope": self.scope,
            "source": self.source,
            "status": str(self.status),
            "step": self.step,
            "progress": self.progress,
            "message": self.message,
            "logs": logs_slice,
            "log_total": self.log_total,
            "result": self.result,
            "error": self.error,
            "triggered_by": self.triggered_by,
            "created_at": self.created_at,
            "finished_at": self.finished_at,
        }


def _format_ts(epoch: float) -> str:
    return datetime.fromtimestamp(epoch).strftime("%Y-%m-%d %H:%M:%S")


def _persist_sync_history(
    job: SyncJob,
    *,
    started_at: str | None = None,
    finished_at: str | None = None,
) -> None:
    """Best-effort persistence of sync job state with observable error logging."""
    records_count = job.result.get("saved_count", 0) if job.result else 0
    try:
        db.record_sync_history(
            job_id=job.id,
            scope=job.scope,
            status=str(job.status),
            source=job.source,
            records_count=records_count,
            message=job.message,
            triggered_by=job.triggered_by,
            started_at=started_at,
            finished_at=finished_at,
            logs=job.logs,
        )
    except Exception:
        logger.exception(
            "Failed to persist sync_history for job %s (status=%s)",
            job.id,
            job.status,
        )


def _record_sync_audit_best_effort(job: SyncJob) -> None:
    """Best-effort audit log for terminal sync outcomes with observable logging."""
    if job.status not in (SyncJobStatus.COMPLETED, SyncJobStatus.ERROR):
        return
    records_count = job.result.get("saved_count", 0) if job.result else 0
    action = (
        "SYNC_COMPLETED" if job.status == SyncJobStatus.COMPLETED else "SYNC_FAILED"
    )
    audit_status = "success" if job.status == SyncJobStatus.COMPLETED else "failure"
    try:
        db.record_audit_log(
            action=action,
            username=job.triggered_by or "system",
            target_type="sync_job",
            target_id=job.id,
            details={
                "scope": job.scope,
                "records_count": records_count,
                "message": job.error or job.message,
            },
            status=audit_status,
        )
    except Exception:
        logger.exception(
            "Failed to record audit log for sync job %s (status=%s)",
            job.id,
            job.status,
        )


class SyncJobManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, SyncJob] = {}
        self._order: list[str] = []
        self._active_id: str | None = None
        self._active_service: AutomateSyncService | None = None

    # ------------------------------------------------------------------ queries
    def get(self, job_id: str) -> SyncJob | None:
        with self._lock:
            return self._jobs.get(job_id)

    def current(self) -> SyncJob | None:
        """The running job, otherwise the most recent one."""
        with self._lock:
            if self._active_id:
                return self._jobs.get(self._active_id)
            return self._jobs[self._order[-1]] if self._order else None

    # ------------------------------------------------------------------ control
    def start(
        self,
        scope: str,
        username: str | None = None,
        password: str | None = None,
        source: str = "manual",
        triggered_by: str = "",
    ) -> SyncJob:
        service = AutomateSyncService(
            username=username, password=password, hospital_scope=scope
        )
        with self._lock:
            if self._active_id:
                raise JobBusyError(
                    "A sync job is already running. Please wait for it to finish."
                )
            job = SyncJob(
                id=str(uuid.uuid4()),
                scope=scope,
                source=source,
                triggered_by=triggered_by,
            )
            self._jobs[job.id] = job
            self._order.append(job.id)
            self._active_id = job.id
            self._active_service = service
            while len(self._order) > MAX_JOBS_KEPT:
                self._jobs.pop(self._order.pop(0), None)

        _persist_sync_history(job, started_at=_format_ts(job.created_at))

        threading.Thread(
            target=self._run,
            args=(job, service),
            daemon=True,
            name=f"sync-{job.id[:8]}",
        ).start()
        return job

    def cancel(self, job_id: str | None = None) -> SyncJob | None:
        """Cancels the running sync job and stops the underlying browser worker."""
        service_to_cancel: AutomateSyncService | None = None
        with self._lock:
            target_id = job_id or self._active_id
            if not target_id:
                return None
            job = self._jobs.get(target_id)
            if not job:
                return None
            if job.status != SyncJobStatus.RUNNING:
                return job

            job.status = SyncJobStatus.CANCELLED
            job.step = "cancelled"
            job.message = "Sync job cancelled by user."
            job.append_log(f"[{job.progress}%] Sync job cancelled by user.")
            job.finished_at = time.time()
            if self._active_id == job.id:
                self._active_id = None
            service_to_cancel = self._active_service
            self._active_service = None

        if service_to_cancel:
            service_to_cancel.cancel()

        _persist_sync_history(job, finished_at=_format_ts(job.finished_at))
        return job

    # ------------------------------------------------------------------ internals
    def _apply(self, job: SyncJob, event: dict[str, Any]) -> None:
        step = event.get("step", "")
        message = event.get("message", "")
        with self._lock:
            if job.status == SyncJobStatus.CANCELLED:
                return
            job.step = step
            if step not in ("error", "cancelled"):  # keep last real progress
                job.progress = int(event.get("progress", job.progress))
            if message:
                job.message = message
                job.append_log(f"[{job.progress}%] {message}")
            if step == "completed":
                job.status = SyncJobStatus.COMPLETED
                job.result = event.get("data")
            elif step == "cancelled":
                job.status = SyncJobStatus.CANCELLED
            elif step == "error":
                job.status = SyncJobStatus.ERROR
                job.error = event.get("error") or message

    def _run(self, job: SyncJob, service: AutomateSyncService) -> None:
        q: queue.Queue[dict[str, Any] | None] = queue.Queue(
            maxsize=MAX_EVENT_QUEUE_SIZE
        )
        worker = threading.Thread(
            target=service.run_sync_events, args=(q,), daemon=True
        )
        worker.start()
        try:
            while True:
                try:
                    item = q.get(timeout=1.0)
                except queue.Empty:
                    if not worker.is_alive():
                        break
                    continue
                if item is None:
                    break
                self._apply(job, item)
        finally:
            with self._lock:
                if (
                    job.status == SyncJobStatus.RUNNING
                ):  # worker died without final event
                    job.status = SyncJobStatus.ERROR
                    job.error = job.error or "Sync job stopped unexpectedly."
                    job.message = job.error
                if job.finished_at is None:
                    job.finished_at = time.time()
                if self._active_id == job.id:
                    self._active_id = None
                if self._active_service is service:
                    self._active_service = None

            _persist_sync_history(job, finished_at=_format_ts(job.finished_at))
            _record_sync_audit_best_effort(job)


job_manager = SyncJobManager()
