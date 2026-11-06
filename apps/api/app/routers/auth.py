from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from .. import database as db
from ..config import ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_TOKEN_EXPIRE_DAYS
from ..dependencies import (
    create_access_token,
    create_refresh_token,
    get_current_user,
    verify_jwt_token,
)
from ..schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    TokenData,
    UserInfo,
)
from ..schemas.common import ApiResponse, MessageData, api_success

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/login", response_model=ApiResponse[TokenData])
def login(payload: LoginRequest, response: Response):
    user = db.authenticate_user(payload.username.strip(), payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password, or account is disabled",
        )

    token = create_access_token(
        {"user_id": user["id"], "username": user["username"], "role": user["role"]}
    )
    refresh_token = create_refresh_token(
        {"user_id": user["id"], "username": user["username"]}
    )

    # Set httpOnly cookies for security
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        samesite="lax",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )

    user_info = UserInfo(
        id=user["id"],
        username=user["username"],
        full_name=user.get("full_name"),
        role=user["role"],
        must_change_password=bool(user["must_change_password"]),
        is_active=bool(user["is_active"]),
        created_at=user.get("created_at"),
    )

    return api_success(
        data=TokenData(
            access_token=token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=user_info,
        )
    )


@router.post("/refresh", response_model=ApiResponse[TokenData])
def refresh(
    request: Request, response: Response, payload: RefreshTokenRequest | None = None
):
    token = None
    if payload and payload.refresh_token:
        token = payload.refresh_token
    elif "refresh_token" in request.cookies:
        token = request.cookies.get("refresh_token")
    else:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.replace("Bearer ", "").strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token not found. Please sign in again.",
        )

    token_data = verify_jwt_token(token, expected_type="refresh")
    user_id = token_data.get("user_id")

    user = db.get_user_by_id(user_id)
    if not user or not user.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is disabled or user not found",
        )

    new_access_token = create_access_token(
        {"user_id": user["id"], "username": user["username"], "role": user["role"]}
    )
    new_refresh_token = create_refresh_token(
        {"user_id": user["id"], "username": user["username"]}
    )

    response.set_cookie(
        key="access_token",
        value=new_access_token,
        httponly=True,
        samesite="lax",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="refresh_token",
        value=new_refresh_token,
        httponly=True,
        samesite="lax",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )

    user_info = UserInfo(
        id=user["id"],
        username=user["username"],
        full_name=user.get("full_name"),
        role=user["role"],
        must_change_password=bool(user["must_change_password"]),
        is_active=bool(user["is_active"]),
        created_at=user.get("created_at"),
    )

    return api_success(
        data=TokenData(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            user=user_info,
        )
    )


@router.post("/logout", response_model=ApiResponse[MessageData])
def logout(response: Response):
    response.delete_cookie(key="access_token", path="/")
    response.delete_cookie(key="refresh_token", path="/api/v1/auth")
    return api_success(data=MessageData(message="Successfully signed out"))


@router.get("/me", response_model=ApiResponse[UserInfo])
def me(current_user: dict[str, Any] = Depends(get_current_user)):
    user_info = UserInfo(
        id=current_user["id"],
        username=current_user["username"],
        full_name=current_user.get("full_name"),
        role=current_user["role"],
        must_change_password=bool(current_user["must_change_password"]),
        is_active=bool(current_user["is_active"]),
        created_at=current_user.get("created_at"),
    )
    return api_success(data=user_info)


@router.post("/change-password", response_model=ApiResponse[MessageData])
def change_password(
    payload: ChangePasswordRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    if len(payload.new_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 8 characters long",
        )
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirmation password do not match",
        )

    try:
        db.update_user_password(
            current_user["id"], payload.new_password, clear_must_change=True
        )
        return api_success(data=MessageData(message="Password changed successfully"))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )
