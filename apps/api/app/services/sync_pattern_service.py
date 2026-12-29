"""Sync & name pattern management service with ReDoS validation and audit logging."""

from __future__ import annotations

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError, ValidationError
from ..schemas.sync_pattern import (
    AdScriptCatalogResponse,
    SyncPatternCreateRequest,
    SyncPatternResponse,
    SyncPatternTestRequest,
    SyncPatternTestResponse,
    SyncPatternUpdateRequest,
)
from .sync.patterns import (
    REQUIRED_PATTERN_TYPES,
    SyncPatternSet,
    validate_sync_pattern,
)


async def list_patterns(
    *,
    pattern_type: str | None = None,
    is_active: bool | None = None,
) -> list[SyncPatternResponse]:
    rows = await db.list_sync_patterns(
        pattern_type=pattern_type,
        is_active=is_active,
    )
    return [SyncPatternResponse(**row) for row in rows]


async def get_pattern(pattern_id: int) -> SyncPatternResponse:
    row = await db.get_sync_pattern_by_id(pattern_id)
    if not row:
        raise NotFoundError("Sync pattern not found")
    return SyncPatternResponse(**row)


async def create_pattern(
    payload: SyncPatternCreateRequest,
    actor: dict[str, Any],
) -> SyncPatternResponse:
    p_type, p_val, p_mode, p_target = validate_sync_pattern(
        pattern_type=payload.pattern_type,
        pattern_value=payload.pattern_value,
        match_mode=payload.match_mode,
        target_value=payload.target_value,
    )
    created = await db.create_sync_pattern(
        pattern_type=p_type,
        pattern_value=p_val,
        match_mode=p_mode,
        target_value=p_target,
        description=payload.description,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
        updated_by=actor.get("id"),
    )
    await db.record_audit_log(
        action="SYNC_PATTERN_CREATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="sync_pattern",
        target_id=str(created["id"]),
        details={
            "pattern_type": created["pattern_type"],
            "pattern_value": created["pattern_value"],
            "match_mode": created["match_mode"],
            "target_value": created["target_value"],
            "sort_order": created["sort_order"],
            "is_active": created["is_active"],
        },
        status="success",
    )
    return SyncPatternResponse(**created)


async def update_pattern(
    pattern_id: int,
    payload: SyncPatternUpdateRequest,
    actor: dict[str, Any],
) -> SyncPatternResponse:
    existing = await db.get_sync_pattern_by_id(pattern_id)
    if not existing:
        raise NotFoundError("Sync pattern not found")

    p_type, p_val, p_mode, p_target = validate_sync_pattern(
        pattern_type=payload.pattern_type,
        pattern_value=payload.pattern_value,
        match_mode=payload.match_mode,
        target_value=payload.target_value,
    )

    if (
        existing["is_active"]
        and existing["pattern_type"] in REQUIRED_PATTERN_TYPES
        and (not payload.is_active or p_type != existing["pattern_type"])
    ):
        remaining = await db.count_active_patterns_by_type(
            existing["pattern_type"], exclude_id=pattern_id
        )
        if remaining == 0:
            raise ValidationError(
                f"ไม่สามารถปิดใช้งานหรือย้ายประเภท pattern สุดท้ายของ '{existing['pattern_type']}' ได้ "
                "(ระบบต้องมี pattern ที่เปิดใช้งานอย่างน้อย 1 รายการ)"
            )

    updated = await db.update_sync_pattern(
        pattern_id,
        pattern_type=p_type,
        pattern_value=p_val,
        match_mode=p_mode,
        target_value=p_target,
        description=payload.description,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
        updated_by=actor.get("id"),
    )
    await db.record_audit_log(
        action="SYNC_PATTERN_UPDATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="sync_pattern",
        target_id=str(pattern_id),
        details={
            "before": {
                "pattern_type": existing["pattern_type"],
                "pattern_value": existing["pattern_value"],
                "match_mode": existing["match_mode"],
                "target_value": existing["target_value"],
                "sort_order": existing["sort_order"],
                "is_active": existing["is_active"],
            },
            "after": {
                "pattern_type": updated["pattern_type"],
                "pattern_value": updated["pattern_value"],
                "match_mode": updated["match_mode"],
                "target_value": updated["target_value"],
                "sort_order": updated["sort_order"],
                "is_active": updated["is_active"],
            },
        },
        status="success",
    )
    return SyncPatternResponse(**updated)


async def delete_pattern(pattern_id: int, actor: dict[str, Any]) -> str:
    existing = await db.get_sync_pattern_by_id(pattern_id)
    if not existing:
        raise NotFoundError("Sync pattern not found")

    if existing["is_active"] and existing["pattern_type"] in REQUIRED_PATTERN_TYPES:
        remaining = await db.count_active_patterns_by_type(
            existing["pattern_type"], exclude_id=pattern_id
        )
        if remaining == 0:
            raise ValidationError(
                f"ไม่สามารถลบ pattern ที่เปิดใช้งานรายการสุดท้ายของ '{existing['pattern_type']}' ได้ "
                "(ระบบต้องมี pattern ที่เปิดใช้งานอย่างน้อย 1 รายการ)"
            )

    deleted = await db.delete_sync_pattern(pattern_id)
    await db.record_audit_log(
        action="SYNC_PATTERN_DELETE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="sync_pattern",
        target_id=str(pattern_id),
        details={
            "pattern_type": deleted["pattern_type"],
            "pattern_value": deleted["pattern_value"],
            "match_mode": deleted["match_mode"],
            "target_value": deleted["target_value"],
        },
        status="success",
    )
    return f"Sync pattern '{deleted['pattern_value']}' deleted successfully"


async def test_patterns(payload: SyncPatternTestRequest) -> SyncPatternTestResponse:
    sample = payload.sample
    if payload.draft is not None:
        p_type, p_val, p_mode, p_target = validate_sync_pattern(
            pattern_type=payload.draft.pattern_type,
            pattern_value=payload.draft.pattern_value,
            match_mode=payload.draft.match_mode,
            target_value=payload.draft.target_value,
        )
        rows = [
            {
                "id": 0,
                "pattern_type": p_type,
                "pattern_value": p_val,
                "match_mode": p_mode,
                "target_value": p_target,
                "sort_order": payload.draft.sort_order,
                "is_active": True,
            }
        ]
        pattern_set = SyncPatternSet.from_rows(rows)
        matches = pattern_set.test_sample(sample, pattern_type=p_type)
    else:
        rows = await db.list_active_sync_patterns(
            pattern_type=payload.pattern_type or None
        )
        pattern_set = SyncPatternSet.from_rows(rows)
        matches = pattern_set.test_sample(
            sample, pattern_type=payload.pattern_type or None
        )

    return SyncPatternTestResponse(
        sample=sample,
        matched=bool(matches),
        matches=matches,
    )


async def get_adscript_catalog() -> AdScriptCatalogResponse:
    data = await db.get_adscript_catalog_data()
    return AdScriptCatalogResponse(**data)
