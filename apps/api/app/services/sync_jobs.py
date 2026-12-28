"""
Background sync jobs facade backed by the PostgreSQL durable queue (`app.queue.sync_queue`).

The browser never holds a long-lived connection: it enqueues a job (returns 202)
and polls its state from PostgreSQL. A dedicated worker process (`python -m app.worker`)
claims and executes one job at a time.
"""

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

from ..core.exceptions import ConflictError
from ..queue import sync_queue
from ..queue.sync_queue import DuplicateAutoJobError, QueueFullError


class SyncJobStatus(StrEnum):
    """Explicit lifecycle states for a background sync job."""

    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    ERROR = "error"
    CANCELLED = "cancelled"


class JobBusyError(ConflictError, RuntimeError):
    """Legacy exception retained for import compatibility."""


@dataclass
class SyncJob:
    id: str
    scope: str
    source: str = "manual"
    status: SyncJobStatus = SyncJobStatus.QUEUED
    step: str = "queued"
    progress: int = 0
    message: str = "อยู่ในคิว กำลังรอเริ่มซิงก์..."
    logs: list[str] = field(default_factory=list)
    log_total: int = 0
    result: dict[str, Any] | None = None
    error: str | None = None
    triggered_by: str = ""
    created_at: float = 0.0
    finished_at: float | None = None
    queue_position: int | None = None

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "SyncJob":
        raw_status = str(data.get("status") or "error")
        try:
            st = SyncJobStatus(raw_status)
        except ValueError:
            st = SyncJobStatus.ERROR
        return cls(
            id=str(data["id"]),
            scope=str(data.get("scope") or "all"),
            source=str(data.get("source") or "manual"),
            status=st,
            step=str(data.get("step") or raw_status),
            progress=int(data.get("progress") or 0),
            message=str(data.get("message") or ""),
            logs=list(data.get("logs") or []),
            log_total=int(data.get("log_total") or 0),
            result=data.get("result"),
            error=data.get("error"),
            triggered_by=str(data.get("triggered_by") or ""),
            created_at=float(data.get("created_at") or 0.0),
            finished_at=data.get("finished_at"),
            queue_position=data.get("queue_position"),
        )

    def to_dict(
        self, tail: int | None = None, log_offset: int | None = None
    ) -> dict[str, Any]:
        logs_slice = self.logs if tail is None else self.logs[-tail:]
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
            "queue_position": self.queue_position,
        }


class SyncJobManager:
    """Stateless facade over `app.queue.sync_queue`."""

    def get(self, job_id: str, *, log_offset: int | None = None) -> SyncJob | None:
        data = sync_queue.get(job_id, log_offset=log_offset)
        return SyncJob.from_dict(data) if data else None

    def current(self) -> SyncJob | None:
        data = sync_queue.current()
        return SyncJob.from_dict(data) if data else None

    def start(
        self,
        scope: str,
        username: str | None = None,
        password: str | None = None,
        source: str = "manual",
        triggered_by: str = "",
    ) -> SyncJob:
        data = sync_queue.enqueue(
            scope=scope,
            source=source,
            triggered_by=triggered_by,
            portal_username=username or "",
            password=password or "",
        )
        return SyncJob.from_dict(data)

    def cancel(self, job_id: str | None = None) -> SyncJob | None:
        data = sync_queue.request_cancel(job_id)
        return SyncJob.from_dict(data) if data else None

    def metrics(self) -> dict[str, Any]:
        return sync_queue.metrics()


job_manager = SyncJobManager()

__all__ = [
    "DuplicateAutoJobError",
    "JobBusyError",
    "QueueFullError",
    "SyncJob",
    "SyncJobManager",
    "SyncJobStatus",
    "job_manager",
]
