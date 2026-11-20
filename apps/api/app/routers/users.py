from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from .. import database as db
from ..dependencies import require_role
from ..schemas.common import ApiResponse, MessageData, api_success
from ..schemas.user import (
    UserCreatedData,
    UserCreateRequest,
    UserResetPasswordRequest,
    UserResponse,
    UserUpdateRequest,
)

router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.get("", response_model=ApiResponse[list[UserResponse]])
@router.get("/", response_model=ApiResponse[list[UserResponse]])
def list_users(admin: dict[str, Any] = Depends(require_role("admin"))):
    users = db.get_all_users()
    safe_users = [
        UserResponse(
            id=u["id"],
            username=u["username"],
            full_name=u.get("full_name"),
            role=u["role"],
            must_change_password=bool(u["must_change_password"]),
            is_active=bool(u["is_active"]),
            hospital_codes=u.get("hospital_codes", []),
            hospitals=u.get("hospitals", []),
            created_at=u.get("created_at"),
            updated_at=u.get("updated_at"),
        )
        for u in users
    ]
    return api_success(data=safe_users)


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
    try:
        must_change = 1 if payload.must_change_password else 0
        new_id = db.create_user(
            username=payload.username.strip(),
            password=payload.password,
            full_name=payload.full_name.strip() if payload.full_name else "",
            role=payload.role.strip(),
            must_change_password=must_change,
            hospital_codes=payload.hospital_codes,
        )
        db.record_audit_log(
            action="USER_CREATE",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="user",
            target_id=str(new_id),
            details={
                "username": payload.username.strip(),
                "role": payload.role.strip(),
                "hospital_codes": payload.hospital_codes,
            },
            status="success",
        )
        return api_success(
            data=UserCreatedData(
                user_id=new_id,
                username=payload.username.strip(),
                role=payload.role.strip(),
            )
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )


@router.put("/{user_id}", response_model=ApiResponse[MessageData])
def update_user(
    user_id: int,
    payload: UserUpdateRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    try:
        is_active = 1 if payload.is_active else 0
        db.update_user(
            user_id=user_id,
            full_name=payload.full_name.strip() if payload.full_name else "",
            role=payload.role.strip(),
            is_active=is_active,
            hospital_codes=payload.hospital_codes,
        )
        db.record_audit_log(
            action="USER_UPDATE",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="user",
            target_id=str(user_id),
            details={
                "role": payload.role.strip(),
                "is_active": is_active,
                "hospital_codes": payload.hospital_codes,
            },
            status="success",
        )
        return api_success(
            data=MessageData(message="User profile updated successfully")
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )


@router.post("/{user_id}/reset-password", response_model=ApiResponse[MessageData])
def reset_password(
    user_id: int,
    payload: UserResetPasswordRequest,
    admin: dict[str, Any] = Depends(require_role("admin")),
):
    try:
        must_change = 1 if payload.must_change_password else 0
        updated = db.reset_user_password(
            user_id=user_id,
            temp_password=payload.new_password,
            must_change_password=must_change,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )
        db.record_audit_log(
            action="USER_RESET_PASSWORD",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="user",
            target_id=str(user_id),
            details="Admin reset password for user",
            status="success",
        )
        return api_success(data=MessageData(message="Password reset successfully"))
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )


@router.delete("/{user_id}", response_model=ApiResponse[MessageData])
def delete_user(user_id: int, admin: dict[str, Any] = Depends(require_role("admin"))):
    try:
        deleted = db.delete_user(user_id)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="User to delete not found"
            )
        db.record_audit_log(
            action="USER_DELETE",
            user_id=admin.get("id"),
            username=admin.get("username", ""),
            role=admin.get("role", "admin"),
            target_type="user",
            target_id=str(user_id),
            details=f"Admin deleted user ID: {user_id}",
            status="success",
        )
        return api_success(data=MessageData(message="User deleted successfully"))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )
