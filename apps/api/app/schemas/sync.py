from typing import Any

from pydantic import BaseModel, Field


class SyncScopeItem(BaseModel):
    key: str
    name: str


class SyncRequest(BaseModel):
    hospital: str = Field(
        default="all",
        description="Hospital scope: all, phyathai, paolo",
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


class SyncEventData(BaseModel):
    step: str
    progress: int
    message: str
    data: dict[str, Any] | None = None
    error: str | None = None


class SyncHistoryItem(BaseModel):
    id: str
    scope: str
    source: str = "manual"
    status: str
    records_count: int = 0
    message: str = ""
    triggered_by: str = ""
    started_at: str
    finished_at: str | None = None
    logs: str = ""


class SyncHistoryListData(BaseModel):
    history: list[SyncHistoryItem]


class SyncQueueStatusData(BaseModel):
    counts: dict[str, int]
    waiting: int
    active: int
    worker_alive: bool
    max_queued: int
    current_job: dict[str, Any] | None = None
