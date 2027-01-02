"""Pydantic schemas for sync & name pattern management and adscript catalog."""

from __future__ import annotations

from pydantic import BaseModel, Field


class SyncPatternResponse(BaseModel):
    id: int
    pattern_type: str
    pattern_value: str
    match_mode: str
    target_value: str | None = None
    description: str | None = None
    sort_order: int = 0
    is_active: bool = True
    updated_by: int | None = None
    updated_by_username: str | None = None
    created_at: str | None = None
    updated_at: str | None = None


class SyncPatternCreateRequest(BaseModel):
    pattern_type: str = Field(..., min_length=1, max_length=64)
    pattern_value: str = Field(..., min_length=1, max_length=256)
    match_mode: str = Field(..., min_length=1, max_length=16)
    target_value: str | None = Field(default=None, max_length=128)
    description: str | None = Field(default=None, max_length=500)
    sort_order: int = Field(default=0, ge=0, le=100000)
    is_active: bool = True


class SyncPatternUpdateRequest(BaseModel):
    pattern_type: str = Field(..., min_length=1, max_length=64)
    pattern_value: str = Field(..., min_length=1, max_length=256)
    match_mode: str = Field(..., min_length=1, max_length=16)
    target_value: str | None = Field(default=None, max_length=128)
    description: str | None = Field(default=None, max_length=500)
    sort_order: int = Field(default=0, ge=0, le=100000)
    is_active: bool = True


class SyncPatternDraft(BaseModel):
    pattern_type: str = Field(..., min_length=1, max_length=64)
    pattern_value: str = Field(..., min_length=1, max_length=256)
    match_mode: str = Field(..., min_length=1, max_length=16)
    target_value: str | None = Field(default=None, max_length=128)
    sort_order: int = Field(default=0, ge=0, le=100000)


class SyncPatternTestRequest(BaseModel):
    sample: str = Field(..., max_length=1000)
    pattern_type: str | None = Field(default=None, max_length=64)
    draft: SyncPatternDraft | None = None


class SyncPatternTestMatch(BaseModel):
    id: int
    pattern_type: str
    pattern_value: str
    match_mode: str
    target_value: str | None = None
    sort_order: int = 0
    matched_text: str


class SyncPatternTestResponse(BaseModel):
    sample: str
    matched: bool
    matches: list[SyncPatternTestMatch]


class AdScriptHospitalItem(BaseModel):
    code: str
    name_th: str
    name_en: str | None = None
    hospital_group: str
    name_patterns: list[str] = Field(default_factory=list)
    ref_no_patterns: list[str] = Field(default_factory=list)


class AdScriptMultisitePrefixItem(BaseModel):
    prefix: str
    office_code: str


class AdScriptCatalogResponse(BaseModel):
    hospitals: list[AdScriptHospitalItem] = Field(default_factory=list)
    hospital_name_prefixes: list[str] = Field(default_factory=list)
    multisite_ref_prefixes: list[AdScriptMultisitePrefixItem] = Field(
        default_factory=list
    )
