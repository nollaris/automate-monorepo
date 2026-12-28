import re

from pydantic import BaseModel, ConfigDict, Field, field_validator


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


class RequesterUpdatePayload(BaseModel):
    """Allowlisted requester fields that can be updated via PATCH /api/v1/requests/{ref_no}."""

    model_config = ConfigDict(extra="forbid")

    name_th: str | None = Field(default=None, max_length=255)
    name_en: str | None = Field(default=None, max_length=255)
    employee_id: str | None = Field(default=None, max_length=64)
    citizen_id: str | None = Field(default=None, max_length=32)
    position: str | None = Field(default=None, max_length=255)
    department_affil: str | None = Field(default=None, max_length=255)
    division: str | None = Field(default=None, max_length=255)
    department: str | None = Field(default=None, max_length=255)

    @field_validator("citizen_id")
    @classmethod
    def validate_citizen_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            return ""
        if "•" in trimmed:
            raise ValueError("ไม่สามารถบันทึกเลขบัตรประชาชนที่ถูกปิดบังได้")
        digits = re.sub(r"\D", "", trimmed)
        if len(digits) != 13:
            raise ValueError("เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก")
        return digits
