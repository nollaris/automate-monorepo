from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class DatabaseStatsData(BaseModel):
    requests_count: int
    logs_count: int
    sync_history_count: int
    users_count: int
    sessions_count: int = 0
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
    clear_credentials: bool = False


class RetentionFieldRange(BaseModel):
    min: int
    max: int


class LogRetentionLimitsData(BaseModel):
    clear_interval_hours: RetentionFieldRange
    audit_retention_days: RetentionFieldRange
    audit_max_records: RetentionFieldRange
    sync_retention_days: RetentionFieldRange
    sync_max_records: RetentionFieldRange
    session_retention_days: RetentionFieldRange


class LogCleanupSummaryData(BaseModel):
    audit_deleted: int = 0
    sync_deleted: int = 0
    sessions_deleted: int = 0
    refresh_tokens_deleted: int = 0
    total_deleted: int = 0


class LogCleanupResultData(LogCleanupSummaryData):
    cleared_at: datetime | str | None = None


class LogRetentionSettingsData(BaseModel):
    auto_clear_enabled: bool
    clear_interval_hours: int
    audit_retention_days: int
    audit_max_records: int
    sync_retention_days: int
    sync_max_records: int
    session_retention_days: int
    last_cleared_at: datetime | str | None = None
    last_clear_summary: LogCleanupSummaryData | None = None
    updated_at: datetime | str | None = None
    limits: LogRetentionLimitsData


class LogRetentionSettingsUpdateRequest(BaseModel):
    auto_clear_enabled: bool = True
    clear_interval_hours: int = Field(default=24, ge=1, le=168)
    audit_retention_days: int = Field(default=90, ge=1, le=365)
    audit_max_records: int = Field(default=50000, ge=100, le=500000)
    sync_retention_days: int = Field(default=30, ge=1, le=365)
    sync_max_records: int = Field(default=1000, ge=50, le=50000)
    session_retention_days: int = Field(default=7, ge=1, le=90)
