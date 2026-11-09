from typing import Any

from pydantic import BaseModel, Field


class SyncScopeItem(BaseModel):
    key: str
    name: str


class SyncRequest(BaseModel):
    hospital: str = Field(
        default="all",
        description="Hospital scope: all, phyathai, paolo, prasit",
    )
    username: str | None = Field(
        default=None,
        description="Optional employee ID or email override",
    )
    password: str | None = Field(
        default=None,
        description="Optional password override",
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

