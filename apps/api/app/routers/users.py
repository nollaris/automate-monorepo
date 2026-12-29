from typing import Any

from fastapi import APIRouter, Depends, status

from ..dependencies import require_role
from ..schemas.common import ApiResponse, MessageData, api_success
from ..schemas.user import (
    UserCreatedData,
    UserCreateRequest,
    UserResetPasswordRequest,
    UserResponse,
    UserUpdateRequest,
)
from ..services import user_service

router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.get("", response_model=ApiResponse[list[UserResponse]])
@router.get("/", response_model=ApiResponse[list[UserResponse]])
def list_users(admin: dict[str, Any] = Depends(require_role("admin"))):
    return api_success(data=user_service.list_users())


@router.post(
    "",
    response_model=ApiResponse[UserCreatedData],
    status_code=status.HTTP_201_CREATED,
)
@router.post(
    "/",
    response_model=ApiResponse[UserCreatedData],
    status_code=status.HTTP_201_CREATED,
)
def create_user(
    payload: UserCreateRequest, admin: dict[str, Any] = Depends(require_role("admin"))
):
    return api_success(data=user_service.create_user(payload, admin))


@router.get("/{user_id}", response_model=ApiResponse[UserResponse])
def get_user(
    user_id: int,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    return api_success(data=user_service.get_user(user_id))


@router.put("/{user_id}", response_model=ApiResponse[MessageData])
def update_user(
    user_id: int,
    payload: UserUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    user_service.update_user(user_id, payload, admin)
    return api_success(data=MessageData(message="User profile updated successfully"))


@router.post("/{user_id}/reset-password", response_model=ApiResponse[MessageData])
def reset_password(
    user_id: int,
    payload: UserResetPasswordRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    user_service.reset_password(user_id, payload, admin)
    return api_success(data=MessageData(message="Password reset successfully"))


@router.delete("/{user_id}", response_model=ApiResponse[MessageData])
def delete_user(user_id: int, admin: dict[str, Any] = Depends(require_role("admin"))):
    user_service.delete_user(user_id, admin)
    return api_success(data=MessageData(message="User deleted successfully"))
