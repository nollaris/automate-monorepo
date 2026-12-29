"""Business logic and audit logging for user administration."""

from typing import Any

from .. import database as db
from ..core.exceptions import NotFoundError
from ..schemas.user import (
    UserCreatedData,
    UserCreateRequest,
    UserResetPasswordRequest,
    UserResponse,
    UserUpdateRequest,
)


def to_user_response(u: dict[str, Any]) -> UserResponse:
    return UserResponse(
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


async def list_users() -> list[UserResponse]:
    return [to_user_response(u) for u in await db.get_all_users()]


async def get_user(user_id: int) -> UserResponse:
    u = await db.get_user_by_id(user_id)
    if not u:
        raise NotFoundError("User not found")
    return to_user_response(u)


async def create_user(
    payload: UserCreateRequest, admin: dict[str, Any]
) -> UserCreatedData:
    must_change = 1 if payload.must_change_password else 0
    username = payload.username.strip()
    role = payload.role.strip()
    new_id = await db.create_user(
        username=username,
        password=payload.password,
        full_name=payload.full_name.strip() if payload.full_name else "",
        role=role,
        must_change_password=must_change,
        hospital_codes=payload.hospital_codes,
    )
    await db.record_audit_log(
        action="USER_CREATE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="user",
        target_id=str(new_id),
        details={
            "username": username,
            "role": role,
            "hospital_codes": payload.hospital_codes,
        },
        status="success",
    )
    return UserCreatedData(user_id=new_id, username=username, role=role)


async def update_user(
    user_id: int, payload: UserUpdateRequest, admin: dict[str, Any]
) -> None:
    is_active = 1 if payload.is_active else 0
    role = payload.role.strip()
    await db.update_user(
        user_id=user_id,
        full_name=payload.full_name.strip() if payload.full_name else "",
        role=role,
        is_active=is_active,
        hospital_codes=payload.hospital_codes,
    )
    await db.record_audit_log(
        action="USER_UPDATE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="user",
        target_id=str(user_id),
        details={
            "role": role,
            "is_active": is_active,
            "hospital_codes": payload.hospital_codes,
        },
        status="success",
    )


async def reset_password(
    user_id: int, payload: UserResetPasswordRequest, admin: dict[str, Any]
) -> None:
    must_change = 1 if payload.must_change_password else 0
    updated = await db.reset_user_password(
        user_id=user_id,
        temp_password=payload.new_password,
        must_change_password=must_change,
    )
    if not updated:
        raise NotFoundError("User not found")
    await db.record_audit_log(
        action="USER_RESET_PASSWORD",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="user",
        target_id=str(user_id),
        details="Admin reset password for user",
        status="success",
    )


async def delete_user(user_id: int, admin: dict[str, Any]) -> None:
    deleted = await db.delete_user(user_id)
    if not deleted:
        raise NotFoundError("User to delete not found")
    await db.record_audit_log(
        action="USER_DELETE",
        user_id=admin.get("id"),
        username=admin.get("username", ""),
        role=admin.get("role", "admin"),
        target_type="user",
        target_id=str(user_id),
        details=f"Admin deleted user ID: {user_id}",
        status="success",
    )
