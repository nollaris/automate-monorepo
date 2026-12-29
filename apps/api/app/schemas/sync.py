from typing import Any

from pydantic import BaseModel, Field


class SyncRequest(BaseModel):
    hospital: str = Field(
        default="all",
        description="Deprecated: sync always runs all portals ('all').",
    )
    username: str = Field(
        ...,
        min_length=1,
        description="Portal employee ID or email (required)",
    )
    password: str = Field(
        ...,
        min_length=1,
        description="Portal password (required)",
    )


class SyncQueueStatusData(BaseModel):
    counts: dict[str, int]
    waiting: int
    active: int
    worker_alive: bool
    max_queued: int
    current_job: dict[str, Any] | None = None
