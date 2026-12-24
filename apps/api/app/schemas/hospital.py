"""Pydantic schemas for Hospital Site management."""

from typing import Literal

from pydantic import BaseModel, Field

HospitalGroup = Literal["phyathai", "paolo", "prasit", "other"]


class HospitalResponse(BaseModel):
    id: int
    code: str
    name_th: str
    name_en: str | None = None
    hospital_group: HospitalGroup
    name_patterns: list[str] = Field(default_factory=list)
    ref_no_patterns: list[str] = Field(default_factory=list)
    is_active: bool = True
    request_count: int = 0
    user_count: int = 0
    created_at: str | None = None
    updated_at: str | None = None


class HospitalCreateRequest(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    name_th: str = Field(min_length=1, max_length=200)
    name_en: str | None = Field(default=None, max_length=200)
    hospital_group: HospitalGroup = "other"
    name_patterns: list[str] = Field(default_factory=list)
    ref_no_patterns: list[str] = Field(default_factory=list)
    is_active: bool = True


class HospitalUpdateRequest(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    name_th: str = Field(min_length=1, max_length=200)
    name_en: str | None = Field(default=None, max_length=200)
    hospital_group: HospitalGroup = "other"
    name_patterns: list[str] = Field(default_factory=list)
    ref_no_patterns: list[str] = Field(default_factory=list)
    is_active: bool = True
