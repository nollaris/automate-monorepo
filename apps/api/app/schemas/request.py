from pydantic import BaseModel, ConfigDict


class AccountPayload(BaseModel):
    username: str
    domain: str | None = ""


class RequestAccountData(BaseModel):
    id: int | None = None
    ref_no: str
    username: str
    domain: str = ""
    status: str = "active"
    created_by: str = "system"
    created_at: str | None = None
    updated_at: str | None = None


class CandidatesData(BaseModel):
    ref_no: str
    candidates: list[str]


class CheckUsernameData(BaseModel):
    available: bool
    username: str
    domain: str


class StatusUpdateData(BaseModel):
    ref_no: str
    status: str
    completed_by: int | None = None
    completed_by_username: str | None = None
    completed_at: str | None = None


class RequestRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    Ref_No: str | None = None
    status: str | None = "pending"


class AutoAssignResultData(BaseModel):
    assigned_requests: int
    message: str
