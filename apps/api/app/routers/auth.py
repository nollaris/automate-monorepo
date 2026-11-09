import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from .. import database as db
from ..config import ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_TOKEN_EXPIRE_DAYS
from ..dependencies import (
    create_access_token,
    create_refresh_token,
    get_current_user,
    hash_token,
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
def login(request: Request, payload: LoginRequest, response: Response):
    client_ip = request.client.host if request.client else ""
    user = db.authenticate_user(payload.username.strip(), payload.password)
    if not user:
        db.record_audit_log(
            action="AUTH_LOGIN_FAILED",
            username=payload.username.strip(),
            target_type="auth",
            details="Failed login attempt: invalid credentials or inactive account",
            ip_address=client_ip,
            status="failed",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password, or account is disabled",
        )

    session_id = str(uuid.uuid4())
    device_info = request.headers.get("user-agent", "")
    session_expires_at = (
        datetime.now(UTC) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    ).strftime("%Y-%m-%d %H:%M:%S")

    db.create_session(
        session_id=session_id,
        user_id=user["id"],
        device_info=device_info,
        expires_at=session_expires_at,
    )

    token = create_access_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "sid": session_id,
        }
    )
    refresh_token = create_refresh_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "sid": session_id,
        }
    )

    token_hash = hash_token(refresh_token)
    db.save_refresh_token(
        session_id=session_id,
        token_hash=token_hash,
        expires_at=session_expires_at,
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
        path="/",
    )

    db.record_audit_log(
        action="AUTH_LOGIN",
        user_id=user["id"],
        username=user["username"],
        role=user["role"],
        target_type="user",
        target_id=str(user["id"]),
        details=f"User signed in via session {session_id[:8]}",
        ip_address=client_ip,
        status="success",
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
    sid = token_data.get("sid")

    token_hash = hash_token(token)
    stored_rt = db.get_refresh_token(token_hash)

    # Reuse Detection & Invalidation:
    # If token not found, or already revoked, or already replaced by another token
    if (
        not stored_rt
        or stored_rt.get("revoked_at")
        or stored_rt.get("replaced_by_token_id")
    ):
        target_sid = sid or (stored_rt["session_id"] if stored_rt else None)
        if target_sid:
            db.revoke_session(target_sid)
        response.delete_cookie(
            key="access_token", path="/", httponly=True, samesite="lax"
        )
        response.delete_cookie(
            key="refresh_token", path="/", httponly=True, samesite="lax"
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked refresh token. Session has been revoked.",
        )

    session_id = stored_rt["session_id"]
    session = db.get_session(session_id)
    if not session or session.get("status") != "active" or session.get("revoked_at"):
        response.delete_cookie(
            key="access_token", path="/", httponly=True, samesite="lax"
        )
        response.delete_cookie(
            key="refresh_token", path="/", httponly=True, samesite="lax"
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked or expired. Please sign in again.",
        )

    user = db.get_user_by_id(user_id)
    if not user or not user.get("is_active"):
        response.delete_cookie(
            key="access_token", path="/", httponly=True, samesite="lax"
        )
        response.delete_cookie(
            key="refresh_token", path="/", httponly=True, samesite="lax"
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is disabled or user not found",
        )

    new_access_token = create_access_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "sid": session_id,
        }
    )
    new_refresh_token = create_refresh_token(
        {
            "user_id": user["id"],
            "username": user["username"],
            "sid": session_id,
        }
    )

    new_token_hash = hash_token(new_refresh_token)
    new_expires_at = (
        datetime.now(UTC) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    ).strftime("%Y-%m-%d %H:%M:%S")

    new_rt_id = db.save_refresh_token(
        session_id=session_id,
        token_hash=new_token_hash,
        expires_at=new_expires_at,
    )
    db.revoke_refresh_token(stored_rt["id"], replaced_by_token_id=new_rt_id)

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
        path="/",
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
def logout(
    request: Request,
    response: Response,
    payload: RefreshTokenRequest | None = None,
):
    sid = None
    # 1. Try extracting session id from access token
    auth_header = request.headers.get("Authorization")
    raw_token = None
    if auth_header and auth_header.startswith("Bearer "):
        raw_token = auth_header.replace("Bearer ", "").strip()
    elif "access_token" in request.cookies:
        raw_token = request.cookies.get("access_token")

    if raw_token:
        try:
            token_data = verify_jwt_token(raw_token, expected_type="access")
            sid = token_data.get("sid")
        except Exception:
            pass

    # 2. If no sid from access token, check refresh token
    if not sid:
        rt = (
            payload.refresh_token
            if payload and payload.refresh_token
            else request.cookies.get("refresh_token")
        )
        if rt:
            try:
                rt_data = verify_jwt_token(rt, expected_type="refresh")
                sid = rt_data.get("sid")
            except Exception:
                pass
            if not sid:
                stored = db.get_refresh_token(hash_token(rt))
                if stored:
                    sid = stored.get("session_id")

    if sid:
        db.revoke_session(sid)

    client_ip = request.client.host if request.client else ""
    db.record_audit_log(
        action="AUTH_LOGOUT",
        target_type="session",
        target_id=sid or "",
        details="User signed out",
        ip_address=client_ip,
        status="success",
    )

    response.delete_cookie(key="access_token", path="/", httponly=True, samesite="lax")
    response.delete_cookie(key="refresh_token", path="/", httponly=True, samesite="lax")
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
        db.record_audit_log(
            action="AUTH_CHANGE_PASSWORD",
            user_id=current_user["id"],
            username=current_user["username"],
            role=current_user["role"],
            target_type="user",
            target_id=str(current_user["id"]),
            details="Password successfully changed",
            status="success",
        )
        return api_success(data=MessageData(message="Password changed successfully"))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Internal error: {str(e)}",
        )
