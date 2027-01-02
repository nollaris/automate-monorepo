import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import database as db
from .core.config import get_settings
from .core.exceptions import AuthenticationError
from .core.types import CurrentUser
from .db.auth import is_expired

security = HTTPBearer(auto_error=False)


def hash_token(token: str) -> str:
    """Computes SHA-256 hash of a token string."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(
    data: dict[str, Any], expires_delta: timedelta | None = None
) -> str:
    settings = get_settings()
    to_encode = data.copy()
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "type": "access", "jti": str(uuid.uuid4())})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(
    data: dict[str, Any], expires_delta: timedelta | None = None
) -> str:
    settings = get_settings()
    to_encode = data.copy()
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    )
    to_encode.update({"exp": expire, "type": "refresh", "jti": str(uuid.uuid4())})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def verify_jwt_token(
    token: str, expected_type: str = "access", *, raise_app_error: bool = False
) -> dict[str, Any]:
    settings = get_settings()

    def _fail(message: str) -> None:
        if raise_app_error:
            raise AuthenticationError(message)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=message,
        )

    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM]
        )
    except jwt.PyJWTError:
        _fail("Token has expired or is invalid")

    token_type = payload.get("type", "access")
    if token_type != expected_type:
        _fail(f"Invalid token type (expected '{expected_type}')")

    if payload.get("user_id") is None:
        _fail("Invalid token payload")

    return payload


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> CurrentUser:
    token = None
    if credentials:
        token = credentials.credentials
    else:
        # Check cookie
        token = request.cookies.get("access_token")

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )

    payload = verify_jwt_token(token, expected_type="access")
    user_id = payload.get("user_id")
    sid = payload.get("sid")

    if sid:
        session = await db.get_session(sid)
        if (
            not session
            or session.get("status") != "active"
            or session.get("revoked_at")
            or is_expired(session.get("expires_at"))
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been revoked or expired. Please sign in again.",
            )

    user = await db.get_user_by_id(user_id)
    if not user or not user.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is disabled or user not found",
        )

    # Attach session id to user context
    user_dict = dict(user)
    if sid:
        user_dict["session_id"] = sid
    return user_dict


def require_role(*allowed_roles: str):
    async def role_checker(
        user: CurrentUser = Depends(get_current_user),
    ) -> CurrentUser:
        if user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )
        return user

    return role_checker
