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
from typing import Any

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
    status: str = "running"  # running | completed | error
    step: str = "queued"
    progress: int = 0
    message: str = "กำลังเริ่มต้น..."
    logs: list[str] = field(default_factory=list)
    result: dict[str, Any] | None = None
    error: str | None = None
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
            "created_at": self.created_at,
            "finished_at": self.finished_at,
        }


class SyncJobManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, SyncJob] = {}
        self._order: list[str] = []
        self._active_id: str | None = None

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
    ) -> SyncJob:
        with self._lock:
            if self._active_id:
                raise JobBusyError("มีงาน Sync กำลังทำงานอยู่ กรุณารอให้เสร็จก่อน")
            job = SyncJob(id=uuid.uuid4().hex[:12], scope=scope, source=source)
            self._jobs[job.id] = job
            self._order.append(job.id)
            self._active_id = job.id
            while len(self._order) > MAX_JOBS_KEPT:
                self._jobs.pop(self._order.pop(0), None)

        service = PaoloSyncService(
            username=username, password=password, hospital_scope=scope
        )
        threading.Thread(
            target=self._run, args=(job, service), daemon=True, name=f"sync-{job.id}"
        ).start()
        return job

    # ------------------------------------------------------------------ internals
    def _apply(self, job: SyncJob, event: dict[str, Any]) -> None:
        step = event.get("step", "")
        message = event.get("message", "")
        with self._lock:
            job.step = step
            if step != "error":  # keep last real progress on failure
                job.progress = int(event.get("progress", job.progress))
            if message:
                job.message = message
                job.logs.append(f"[{job.progress}%] {message}")
                if len(job.logs) > MAX_LOG_LINES:
                    del job.logs[: len(job.logs) - MAX_LOG_LINES]
            if step == "completed":
                job.status = "completed"
                job.result = event.get("data")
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


job_manager = SyncJobManager()

