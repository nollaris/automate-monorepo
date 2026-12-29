"""Hospital site domain service with audit logging."""

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError
from ..schemas.hospital import (
    HospitalCreateRequest,
    HospitalResponse,
    HospitalUpdateRequest,
)


async def list_hospitals() -> list[HospitalResponse]:
    rows = await db.list_hospitals()
    return [HospitalResponse(**row) for row in rows]


async def get_hospital(hospital_id: int) -> HospitalResponse:
    row = await db.get_hospital_by_id(hospital_id)
    if not row:
        raise NotFoundError("Hospital site not found")
    return HospitalResponse(**row)


async def create_hospital(
    payload: HospitalCreateRequest,
    actor: dict[str, Any],
) -> HospitalResponse:
    created = await db.create_hospital(
        code=payload.code,
        name_th=payload.name_th,
        name_en=payload.name_en,
        hospital_group=payload.hospital_group,
        name_patterns=payload.name_patterns,
        ref_no_patterns=payload.ref_no_patterns,
        is_active=payload.is_active,
    )
    await db.record_audit_log(
        action="HOSPITAL_CREATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="hospital",
        target_id=str(created["id"]),
        details={
            "code": created["code"],
            "name_th": created["name_th"],
            "hospital_group": created["hospital_group"],
            "name_patterns": created["name_patterns"],
            "ref_no_patterns": created["ref_no_patterns"],
            "is_active": created["is_active"],
        },
        status="success",
    )
    return HospitalResponse(**created)


async def update_hospital(
    hospital_id: int,
    payload: HospitalUpdateRequest,
    actor: dict[str, Any],
) -> HospitalResponse:
    updated = await db.update_hospital(
        hospital_id,
        code=payload.code,
        name_th=payload.name_th,
        name_en=payload.name_en,
        hospital_group=payload.hospital_group,
        name_patterns=payload.name_patterns,
        ref_no_patterns=payload.ref_no_patterns,
        is_active=payload.is_active,
    )
    await db.record_audit_log(
        action="HOSPITAL_UPDATE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="hospital",
        target_id=str(hospital_id),
        details={
            "code": updated["code"],
            "name_th": updated["name_th"],
            "hospital_group": updated["hospital_group"],
            "name_patterns": updated["name_patterns"],
            "ref_no_patterns": updated["ref_no_patterns"],
            "is_active": updated["is_active"],
        },
        status="success",
    )
    return HospitalResponse(**updated)


async def delete_hospital(hospital_id: int, actor: dict[str, Any]) -> str:
    deleted = await db.delete_hospital(hospital_id)
    await db.record_audit_log(
        action="HOSPITAL_DELETE",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", "admin"),
        target_type="hospital",
        target_id=str(hospital_id),
        details={
            "code": deleted["code"],
            "name_th": deleted["name_th"],
        },
        status="success",
    )
    return f"Hospital site '{deleted['code']}' deleted successfully"
