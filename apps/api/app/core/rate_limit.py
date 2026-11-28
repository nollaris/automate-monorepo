"""In-memory sliding-window rate limiter for data-table endpoints.

Limits are applied per authenticated user (falling back to client IP) and per
scope, so list/summary/filter calls cannot be spammed by rapid paging.
State is process-local; use a shared store (e.g. Redis) if running multiple
workers.
"""

from __future__ import annotations

import math
import os
import threading
import time
from collections import defaultdict, deque
from typing import Any

from fastapi import Depends, HTTPException, Request, status

from ..dependencies import get_current_user

DATA_TABLE_LIMIT = int(os.getenv("DATA_TABLE_RATE_LIMIT", "60"))
DATA_TABLE_WINDOW_SECONDS = float(os.getenv("DATA_TABLE_RATE_WINDOW", "10"))
AUTH_LOGIN_LIMIT = int(os.getenv("AUTH_LOGIN_RATE_LIMIT", "10"))
AUTH_LOGIN_WINDOW_SECONDS = float(os.getenv("AUTH_LOGIN_RATE_WINDOW", "60"))
AUTH_REFRESH_LIMIT = int(os.getenv("AUTH_REFRESH_RATE_LIMIT", "30"))
AUTH_REFRESH_WINDOW_SECONDS = float(os.getenv("AUTH_REFRESH_RATE_WINDOW", "60"))
UPLOAD_LIMIT = int(os.getenv("UPLOAD_RATE_LIMIT", "20"))
UPLOAD_WINDOW_SECONDS = float(os.getenv("UPLOAD_RATE_WINDOW", "60"))

_lock = threading.Lock()
_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    """Clear all counters (used by tests)."""
    with _lock:
        _hits.clear()


def _check(key: tuple[str, str], limit: int, window: float) -> float | None:
    """Record a hit. Returns seconds to wait if limited, else None."""
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and now - q[0] >= window:
            q.popleft()
        if len(q) >= limit:
            return max(window - (now - q[0]), 0.0)
        q.append(now)
        return None


def _enforce_rate_limit(scope: str, subject: str, max_calls: int, win: float) -> None:
    retry_after = _check((scope, subject), max_calls, win)
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please slow down and try again shortly.",
            headers={"Retry-After": str(max(1, math.ceil(retry_after)))},
        )


def rate_limit(
    scope: str,
    limit: int | None = None,
    window: float | None = None,
    *,
    limit_attr: str = "DATA_TABLE_LIMIT",
    window_attr: str = "DATA_TABLE_WINDOW_SECONDS",
):
    """Build a FastAPI dependency enforcing `limit` calls per `window` seconds per user."""

    def dependency(
        request: Request,
        current_user: dict[str, Any] = Depends(get_current_user),
    ) -> None:
        max_calls = limit if limit is not None else int(globals()[limit_attr])
        win = window if window is not None else float(globals()[window_attr])
        ident = current_user.get("id")
        subject = (
            f"user:{ident}"
            if ident is not None
            else f"ip:{request.client.host if request.client else 'unknown'}"
        )
        _enforce_rate_limit(scope, subject, max_calls, win)

    return dependency


def ip_rate_limit(
    scope: str,
    limit: int | None = None,
    window: float | None = None,
    *,
    limit_attr: str = "AUTH_LOGIN_LIMIT",
    window_attr: str = "AUTH_LOGIN_WINDOW_SECONDS",
):
    """Build a FastAPI dependency enforcing `limit` calls per `window` seconds per client IP."""

    def dependency(request: Request) -> None:
        max_calls = limit if limit is not None else int(globals()[limit_attr])
        win = window if window is not None else float(globals()[window_attr])
        client_ip = request.client.host if request.client else "unknown"
        _enforce_rate_limit(scope, f"ip:{client_ip}", max_calls, win)

    return dependency


data_table_rate_limit = rate_limit("data-table")
login_rate_limit = ip_rate_limit(
    "auth-login",
    limit_attr="AUTH_LOGIN_LIMIT",
    window_attr="AUTH_LOGIN_WINDOW_SECONDS",
)
refresh_rate_limit = ip_rate_limit(
    "auth-refresh",
    limit_attr="AUTH_REFRESH_LIMIT",
    window_attr="AUTH_REFRESH_WINDOW_SECONDS",
)
upload_rate_limit = rate_limit(
    "uploads",
    limit_attr="UPLOAD_LIMIT",
    window_attr="UPLOAD_WINDOW_SECONDS",
)
