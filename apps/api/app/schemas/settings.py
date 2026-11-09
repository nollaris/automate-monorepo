from pydantic import BaseModel


class DatabaseStatsData(BaseModel):
    requests_count: int
    logs_count: int
    sync_history_count: int
    users_count: int
    db_size_bytes: int
    db_path: str


class ClearRequestsRequest(BaseModel):
    confirm: bool = True


class ClearLogsRequest(BaseModel):
    older_than_days: int | None = None
