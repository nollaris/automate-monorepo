"""Authentication HTTP routes (thin adapter over `auth_service`)."""

from typing import Any

from fastapi import APIRouter, Depends, Request, Response

from ..config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    COOKIE_SECURE,
    REFRESH_TOKEN_EXPIRE_DAYS,
)
from ..core.exceptions import AuthenticationError
from ..dependencies import get_current_user
from ..schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    TokenData,
    UserInfo,
)
from ..schemas.common import ApiResponse, MessageData, api_success
from ..services import auth_service

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _set_auth_cookies(
    response: Response, access_token: str, refresh_token: str
) -> None:
    """Set httpOnly auth cookies with environment-aware Secure flag."""
    common = {
        "httponly": True,
        "samesite": "lax",
        "secure": COOKIE_SECURE,
        "path": "/",
    }
    response.set_cookie(
        key="access_token",
        value=access_token,
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        **common,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        **common,
    )


def _clear_auth_cookies(response: Response) -> None:
    """Clear auth cookies using matching attributes."""
    common = {
        "path": "/",
        "httponly": True,
        "samesite": "lax",
        "secure": COOKIE_SECURE,
    }
    response.delete_cookie(key="access_token", **common)
    response.delete_cookie(key="refresh_token", **common)


def _extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header.replace("Bearer ", "").strip()
    return None


@router.post("/login", response_model=ApiResponse[TokenData])
def login(request: Request, payload: LoginRequest, response: Response):
    client_ip = request.client.host if request.client else ""
    device_info = request.headers.get("user-agent", "")
    token_data = auth_service.login_user(
        payload.username,
        payload.password,
        device_info=device_info,
        client_ip=client_ip,
    )
    _set_auth_cookies(response, token_data.access_token, token_data.refresh_token)
    return api_success(data=token_data)


@router.post("/refresh", response_model=ApiResponse[TokenData])
def refresh(
    request: Request, response: Response, payload: RefreshTokenRequest | None = None
):
    token = (
        (payload.refresh_token if payload and payload.refresh_token else None)
        or request.cookies.get("refresh_token")
        or _extract_bearer_token(request)
    )
    try:
        token_data = auth_service.refresh_session_tokens(token)
    except AuthenticationError:
        _clear_auth_cookies(response)
        raise

    _set_auth_cookies(response, token_data.access_token, token_data.refresh_token)
    return api_success(data=token_data)


@router.post("/logout", response_model=ApiResponse[MessageData])
def logout(
    request: Request,
    response: Response,
    payload: RefreshTokenRequest | None = None,
):
    access_token = _extract_bearer_token(request) or request.cookies.get("access_token")
    refresh_token = (
        payload.refresh_token
        if payload and payload.refresh_token
        else request.cookies.get("refresh_token")
    )
    client_ip = request.client.host if request.client else ""
    auth_service.logout_session(
        access_token=access_token,
        refresh_token=refresh_token,
        client_ip=client_ip,
    )
    _clear_auth_cookies(response)
    return api_success(data=MessageData(message="Successfully signed out"))


@router.get("/me", response_model=ApiResponse[UserInfo])
def me(current_user: dict[str, Any] = Depends(get_current_user)):
    return api_success(data=auth_service.build_user_info(current_user))


@router.post("/change-password", response_model=ApiResponse[MessageData])
def change_password(
    payload: ChangePasswordRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    auth_service.change_user_password(
        current_user, payload.new_password, payload.confirm_password
    )
    return api_success(data=MessageData(message="Password changed successfully"))
