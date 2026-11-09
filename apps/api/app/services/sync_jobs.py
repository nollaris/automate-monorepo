"""
Background sync jobs.

The browser never holds a long-lived connection: it starts a job (returns instantly)
and polls its state. This avoids proxy buffering/timeouts (Next.js gzips and cuts
streams at ~30s) and lets a sync keep running if the user closes the dialog.

Only ONE job runs at a time so we never hit Cloudflare with parallel sessions.
"""

import queue
import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from .. import database as db
from .paolo_sync_service import PaoloSyncService

MAX_LOG_LINES = 300
MAX_JOBS_KEPT = 20


class JobBusyError(RuntimeError):
    """Raised when a sync job is already running."""


@dataclass
class SyncJob:
    id: str
    scope: str
    source: str = "manual"  # manual | auto
    status: str = "running"  # running | completed | error | cancelled
    step: str = "queued"
    progress: int = 0
    message: str = "กำลังเริ่มต้น..."
    logs: list[str] = field(default_factory=list)
    result: dict[str, Any] | None = None
    error: str | None = None
    triggered_by: str = ""
    created_at: float = field(default_factory=time.time)
    finished_at: float | None = None

    def to_dict(self, tail: int = MAX_LOG_LINES) -> dict[str, Any]:
        # NB: credentials are never stored on the job, so they can't leak here.
        return {
            "id": self.id,
            "scope": self.scope,
            "source": self.source,
            "status": self.status,
            "step": self.step,
            "progress": self.progress,
            "message": self.message,
            "logs": self.logs[-tail:],
            "result": self.result,
            "error": self.error,
            "triggered_by": self.triggered_by,
            "created_at": self.created_at,
            "finished_at": self.finished_at,
        }


class SyncJobManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, SyncJob] = {}
        self._order: list[str] = []
        self._active_id: str | None = None
        self._active_service: PaoloSyncService | None = None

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
        with self._lock:
            if self._active_id:
                raise JobBusyError("มีงาน Sync กำลังทำงานอยู่ กรุณารอให้เสร็จก่อน")
            job = SyncJob(
                id=uuid.uuid4().hex[:12],
                scope=scope,
                source=source,
                triggered_by=triggered_by,
            )
            self._jobs[job.id] = job
            self._order.append(job.id)
            self._active_id = job.id
            while len(self._order) > MAX_JOBS_KEPT:
                self._jobs.pop(self._order.pop(0), None)

        service = PaoloSyncService(
            username=username, password=password, hospital_scope=scope
        )
        with self._lock:
            self._active_service = service

        # Persist initial record in SQLite sync_history
        try:
            db.record_sync_history(
                job_id=job.id,
                scope=job.scope,
                status="running",
                source=job.source,
                message=job.message,
                triggered_by=job.triggered_by,
                started_at=datetime.fromtimestamp(job.created_at).strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),
                logs=job.logs,
            )
        except Exception:
            pass

        threading.Thread(
            target=self._run, args=(job, service), daemon=True, name=f"sync-{job.id}"
        ).start()
        return job

    def cancel(self, job_id: str | None = None) -> SyncJob | None:
        """Cancels the running sync job and stops the underlying browser worker."""
        with self._lock:
            target_id = job_id or self._active_id
            if not target_id:
                return None
            job = self._jobs.get(target_id)
            if not job:
                return None
            if job.status != "running":
                return job

            job.status = "cancelled"
            job.step = "cancelled"
            job.message = "งาน Sync ถูกยกเลิกโดยผู้ใช้งาน"
            job.logs.append(f"[{job.progress}%] งาน Sync ถูกยกเลิกโดยผู้ใช้งาน")
            job.finished_at = time.time()
            self._active_id = None

            if self._active_service:
                self._active_service.cancel()
                self._active_service = None

        # Update SQLite sync_history
        try:
            db.record_sync_history(
                job_id=job.id,
                scope=job.scope,
                status="cancelled",
                source=job.source,
                records_count=job.result.get("saved_count", 0) if job.result else 0,
                message=job.message,
                triggered_by=job.triggered_by,
                finished_at=datetime.fromtimestamp(job.finished_at).strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),
                logs=job.logs,
            )
        except Exception:
            pass

        return job

    # ------------------------------------------------------------------ internals
    def _apply(self, job: SyncJob, event: dict[str, Any]) -> None:
        step = event.get("step", "")
        message = event.get("message", "")
        with self._lock:
            job.step = step
            if step != "error" and step != "cancelled":  # keep last real progress
                job.progress = int(event.get("progress", job.progress))
            if message:
                job.message = message
                job.logs.append(f"[{job.progress}%] {message}")
                if len(job.logs) > MAX_LOG_LINES:
                    del job.logs[: len(job.logs) - MAX_LOG_LINES]
            if step == "completed":
                job.status = "completed"
                job.result = event.get("data")
            elif step == "cancelled":
                job.status = "cancelled"
            elif step == "error":
                job.status = "error"
                job.error = event.get("error") or message

    def _run(self, job: SyncJob, service: PaoloSyncService) -> None:
        q: queue.Queue = queue.Queue()
        worker = threading.Thread(
            target=service._run_sync_worker, args=(q,), daemon=True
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
                if job.status == "running":  # worker died without a final event
                    job.status = "error"
                    job.error = job.error or "งาน Sync หยุดทำงานโดยไม่คาดคิด"
                    job.message = job.error
                job.finished_at = time.time()
                self._active_id = None
                self._active_service = None

            # Persist finished state into SQLite sync_history
            try:
                db.record_sync_history(
                    job_id=job.id,
                    scope=job.scope,
                    status=job.status,
                    source=job.source,
                    records_count=job.result.get("saved_count", 0)
                    if job.result
                    else 0,
                    message=job.message,
                    triggered_by=job.triggered_by,
                    finished_at=datetime.fromtimestamp(job.finished_at).strftime(
                        "%Y-%m-%d %H:%M:%S"
                    ),
                    logs=job.logs,
                )
            except Exception:
                pass



job_manager = SyncJobManager()

