"""Admin-only HTTP routes for Hospital Site & document pattern management."""

from typing import Any

from fastapi import APIRouter, Depends, status

from ..dependencies import require_role
from ..schemas.common import ApiResponse, MessageData, api_success
from ..schemas.hospital import (
    HospitalCreateRequest,
    HospitalResponse,
    HospitalUpdateRequest,
)
from ..services import hospital_service

router = APIRouter(prefix="/api/v1/hospitals", tags=["hospitals"])


@router.get("", response_model=ApiResponse[list[HospitalResponse]])
@router.get("/", response_model=ApiResponse[list[HospitalResponse]])
def list_hospitals(admin: dict[str, Any] = Depends(require_role("admin"))):
    return api_success(data=hospital_service.list_hospitals())


@router.get("/{hospital_id}", response_model=ApiResponse[HospitalResponse])
def get_hospital(
    hospital_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=hospital_service.get_hospital(hospital_id))


@router.post(
    "",
    response_model=ApiResponse[HospitalResponse],
    status_code=status.HTTP_201_CREATED,
)
@router.post(
    "/",
    response_model=ApiResponse[HospitalResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_hospital(
    payload: HospitalCreateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    created = hospital_service.create_hospital(payload, actor=admin)
    return api_success(data=created)


@router.put("/{hospital_id}", response_model=ApiResponse[HospitalResponse])
def update_hospital(
    hospital_id: int,
    payload: HospitalUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    updated = hospital_service.update_hospital(hospital_id, payload, actor=admin)
    return api_success(data=updated)


@router.delete("/{hospital_id}", response_model=ApiResponse[MessageData])
def delete_hospital(
    hospital_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    message = hospital_service.delete_hospital(hospital_id, actor=admin)
    return api_success(data=MessageData(message=message))
