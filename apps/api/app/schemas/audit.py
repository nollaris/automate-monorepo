from pydantic import BaseModel


class AuditLogItem(BaseModel):
    id: int
    timestamp: str
    user_id: int | None = None
    username: str = ""
    role: str = ""
    action: str
    target_type: str = ""
    target_id: str = ""
    details: str = ""
    ip_address: str = ""
    status: str = "success"


class AuditLogListData(BaseModel):
    logs: list[AuditLogItem]


class ClearAuditLogsRequest(BaseModel):
    older_than_days: int | None = None
