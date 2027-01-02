"""Authentication HTTP routes (thin adapter over `auth_service`)."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ..core.config import Settings, get_settings
from ..core.exceptions import AuthenticationError
from ..core.rate_limit import login_rate_limit, refresh_rate_limit
from ..core.types import CurrentUser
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


def _get_request_settings(request: Request) -> Settings:
    app_settings = getattr(getattr(request.app, "state", None), "settings", None)
    if app_settings is not None:
        return app_settings
    return get_settings()


def _set_auth_cookies(
    request: Request, response: Response, access_token: str, refresh_token: str
) -> None:
    """Set httpOnly auth cookies using the active app settings."""
    settings = _get_request_settings(request)
    common = {
        "httponly": True,
        "samesite": "lax",
        "secure": bool(settings.COOKIE_SECURE),
        "path": "/",
    }
    response.set_cookie(
        key="access_token",
        value=access_token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        **common,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        **common,
    )


def _clear_auth_cookies(request: Request, response: Response) -> None:
    """Clear auth cookies using matching attributes."""
    settings = _get_request_settings(request)
    common = {
        "path": "/",
        "httponly": True,
        "samesite": "lax",
        "secure": bool(settings.COOKIE_SECURE),
    }
    response.delete_cookie(key="access_token", **common)
    response.delete_cookie(key="refresh_token", **common)


def _extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header.replace("Bearer ", "").strip()
    return None


@router.post(
    "/login",
    response_model=ApiResponse[TokenData],
    dependencies=[Depends(login_rate_limit)],
)
async def login(request: Request, payload: LoginRequest, response: Response):
    device_info = request.headers.get("user-agent", "")
    token_data = await auth_service.login_user(
        payload.username,
        payload.password,
        device_info=device_info,
    )
    _set_auth_cookies(
        request, response, token_data.access_token, token_data.refresh_token
    )
    return api_success(data=token_data)


@router.post(
    "/refresh",
    response_model=ApiResponse[TokenData],
    dependencies=[Depends(refresh_rate_limit)],
)
async def refresh(
    request: Request, response: Response, payload: RefreshTokenRequest | None = None
):
    token = (
        (payload.refresh_token if payload and payload.refresh_token else None)
        or request.cookies.get("refresh_token")
        or _extract_bearer_token(request)
    )
    try:
        token_data = await auth_service.refresh_session_tokens(token)
    except AuthenticationError:
        _clear_auth_cookies(request, response)
        raise
    except HTTPException as exc:
        if exc.status_code == 401:
            _clear_auth_cookies(request, response)
        raise

    _set_auth_cookies(
        request, response, token_data.access_token, token_data.refresh_token
    )
    return api_success(data=token_data)


@router.post("/logout", response_model=ApiResponse[MessageData])
async def logout(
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
    await auth_service.logout_session(
        access_token=access_token,
        refresh_token=refresh_token,
    )
    _clear_auth_cookies(request, response)
    return api_success(data=MessageData(message="Successfully signed out"))


@router.get("/me", response_model=ApiResponse[UserInfo])
async def me(current_user: CurrentUser = Depends(get_current_user)):
    return api_success(data=auth_service.build_user_info(current_user))


@router.post("/change-password", response_model=ApiResponse[MessageData])
async def change_password(
    payload: ChangePasswordRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    await auth_service.change_user_password(
        current_user, payload.new_password, payload.confirm_password
    )
    return api_success(data=MessageData(message="Password changed successfully"))
