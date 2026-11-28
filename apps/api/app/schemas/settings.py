from typing import Literal

from pydantic import BaseModel, Field


class DatabaseStatsData(BaseModel):
    requests_count: int
    logs_count: int
    sync_history_count: int
    users_count: int
    db_size_bytes: int
    db_dsn: str


class ClearRequestsRequest(BaseModel):
    confirm: bool = True


class ClearLogsRequest(BaseModel):
    older_than_days: int | None = None


class AutoSyncSettingsData(BaseModel):
    enabled: bool
    scope: Literal["all", "paolo", "phyathai"]
    interval_minutes: int
    portal_username: str
    has_password: bool
    last_run_at: str | None = None
    updated_at: str | None = None


class AutoSyncSettingsUpdateRequest(BaseModel):
    enabled: bool
    scope: Literal["all", "paolo", "phyathai"] = "all"
    interval_minutes: int = Field(default=60, ge=5, le=1440)
    portal_username: str = ""
    portal_password: str | None = None
