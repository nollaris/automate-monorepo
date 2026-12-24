"""Pydantic schemas for Urgent Requests API."""

from typing import Literal

from pydantic import BaseModel, Field, SecretStr

UrgentStatus = Literal["pending", "in_progress", "completed", "cancelled"]
UrgentMatchStatus = Literal["unmatched", "needs_review", "matched"]


class UrgentHospitalItem(BaseModel):
    id: int
    code: str
    name_th: str


class UrgentAccountItem(BaseModel):
    code: str
    name_th: str
    provisioned_username: str | None = None


class UrgentAssigneeItem(BaseModel):
    id: int
    username: str
    full_name: str
    assignment_source: str


class UrgentMatchedRequestSummary(BaseModel):
    id: int
    ref_no: str
    name_th: str | None = None
    name_en: str | None = None
    employee_id: str | None = None
    req_type: str | None = None
    status: str | None = None


class UrgentMatchCandidate(BaseModel):
    id: int
    request_id: int
    ref_no: str
    name_th: str | None = None
    name_en: str | None = None
    employee_id: str | None = None
    req_type: str | None = None
    request_status: str | None = None
    hospital_codes: str = ""
    link_status: str
    match_reason: str | None = None
    match_score: int = 0
    decided_at: str | None = None
    created_at: str | None = None


class UrgentRequestItem(BaseModel):
    id: int
    urgent_code: str
    request_id: str | None = None
    req_type: str
    name_th: str | None = None
    name_en: str | None = None
    employee_id: str | None = None
    position: str | None = None
    department_affil: str | None = None
    division: str | None = None
    department: str | None = None
    provisioned_username: str | None = None
    provisioned_email: str | None = None
    additional_info: str | None = None
    status: UrgentStatus
    match_status: UrgentMatchStatus
    matched_request_id: int | None = None
    matched_request: UrgentMatchedRequestSummary | None = None
    matched_at: str | None = None
    has_pdf: bool = False
    pdf_original_name: str | None = None
    pdf_size_bytes: int | None = None
    pdf_uploaded_at: str | None = None
    has_password: bool = False
    password_set_at: str | None = None
    password_expires_at: str | None = None
    password_purged_at: str | None = None
    hospitals: list[UrgentHospitalItem] = Field(default_factory=list)
    accounts: list[UrgentAccountItem] = Field(default_factory=list)
    assignees: list[UrgentAssigneeItem] = Field(default_factory=list)
    match_candidates: list[UrgentMatchCandidate] = Field(default_factory=list)
    created_by: int | None = None
    completed_by: int | None = None
    completed_at: str | None = None
    created_at: str | None = None
    updated_at: str | None = None


class UrgentPdfParseResult(BaseModel):
    temp_token: str
    original_name: str
    size_bytes: int
    parsed_ok: bool
    warnings: list[str] = Field(default_factory=list)
    request_id: str = ""
    req_type: str = "ไม่ระบุ"
    name_th: str = ""
    name_en: str = ""
    employee_id: str = ""
    position: str = ""
    department_affil: str = ""
    division: str = ""
    department: str = ""
    additional_info: str = ""
    hospital_ids: list[int] = Field(default_factory=list)
    hospital_labels: list[str] = Field(default_factory=list)
    account_codes: list[str] = Field(default_factory=list)


class UrgentCreatePayload(BaseModel):
    request_id: str | None = None
    req_type: str = "ไม่ระบุ"
    name_th: str | None = None
    name_en: str | None = None
    employee_id: str | None = None
    position: str | None = None
    department_affil: str | None = None
    division: str | None = None
    department: str | None = None
    provisioned_username: str | None = None
    provisioned_email: str | None = None
    password: SecretStr | None = Field(default=None, max_length=256)
    additional_info: str | None = None
    hospital_ids: list[int] = Field(default_factory=list)
    account_codes: list[str] = Field(default_factory=list)
    assignee_ids: list[int] | None = None
    pdf_temp_token: str | None = None
    pdf_original_name: str | None = None


class UrgentUpdatePayload(BaseModel):
    request_id: str | None = None
    req_type: str | None = None
    name_th: str | None = None
    name_en: str | None = None
    employee_id: str | None = None
    position: str | None = None
    department_affil: str | None = None
    division: str | None = None
    department: str | None = None
    provisioned_username: str | None = None
    provisioned_email: str | None = None
    additional_info: str | None = None
    hospital_ids: list[int] | None = None
    account_codes: list[str] | None = None
    assignee_ids: list[int] | None = None


class UrgentStatusUpdatePayload(BaseModel):
    status: UrgentStatus


class UrgentPasswordSetPayload(BaseModel):
    password: SecretStr = Field(min_length=1, max_length=256)
    retention_days: int | None = Field(default=None, ge=1, le=90)


class UrgentPasswordRevealData(BaseModel):
    password: str
    expires_at: str | None = None


class UrgentMatchActionPayload(BaseModel):
    request_id: int = Field(gt=0)


class UrgentMatchRunResult(BaseModel):
    checked: int
    auto_matched: int
    needs_review: int
    new_suggestions: int


class UrgentRefCheckResult(BaseModel):
    found: bool
    request: UrgentMatchedRequestSummary | None = None
    already_completed: bool = False
    already_matched_urgent_code: str | None = None
