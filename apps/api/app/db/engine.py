"""Centralized SQLAlchemy 2.0 AsyncEngine, async_sessionmaker, and DB utilities."""

from __future__ import annotations

import asyncio
import ipaddress
import uuid
import weakref
from collections.abc import AsyncGenerator, AsyncIterator, Mapping
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit, urlunsplit

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from .. import config
from ..core.config import get_settings

_INIT_DB_ADVISORY_LOCK_KEY = 0x4155544F_494E4954  # "AUTOINIT"
_initialized_dsns: set[str] = set()

# Per-event-loop engine/sessionmaker/lock registries to avoid cross-loop Future errors
_engines_by_loop: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, dict[str, AsyncEngine]
] = weakref.WeakKeyDictionary()
_sessionmakers_by_loop: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, dict[str, async_sessionmaker[AsyncSession]]
] = weakref.WeakKeyDictionary()
_init_locks_by_loop: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, asyncio.Lock
] = weakref.WeakKeyDictionary()


def normalize_row(mapping: Mapping[str, Any]) -> dict[str, Any]:
    """Converts SQLAlchemy RowMapping values to clean JSON-friendly primitives."""
    row: dict[str, Any] = {}
    for key, value in mapping.items():
        if isinstance(value, datetime):
            dt = (
                value.astimezone(UTC)
                if value.tzinfo is not None
                else value.replace(tzinfo=UTC)
            )
            row[key] = dt.isoformat()
        elif isinstance(value, uuid.UUID):
            row[key] = str(value)
        elif isinstance(value, (ipaddress.IPv4Address, ipaddress.IPv6Address)):
            row[key] = str(value)
        else:
            row[key] = value
    return row


def _resolve_dsn(dsn: str | None = None) -> str:
    raw = (dsn or config.DATABASE_URL or "").strip()
    if not raw.startswith(("postgresql://", "postgres://", "postgresql+asyncpg://")):
        raise ValueError(
            "Only PostgreSQL DSNs (postgresql://, postgres://, or postgresql+asyncpg://) are supported."
        )
    return raw


def to_sqlalchemy_async_url(dsn: str | None = None) -> str:
    """Normalizes a PostgreSQL DSN to the SQLAlchemy asyncpg dialect URL."""
    raw = _resolve_dsn(dsn)
    if raw.startswith("postgresql+asyncpg://"):
        return raw
    if raw.startswith("postgres://"):
        return "postgresql+asyncpg://" + raw[len("postgres://") :]
    return "postgresql+asyncpg://" + raw[len("postgresql://") :]


def to_asyncpg_url(dsn: str | None = None) -> str:
    """Normalizes a PostgreSQL DSN for direct asyncpg connections (e.g. LISTEN)."""
    raw = _resolve_dsn(dsn)
    if raw.startswith("postgresql+asyncpg://"):
        return "postgresql://" + raw[len("postgresql+asyncpg://") :]
    if raw.startswith("postgres://"):
        return "postgresql://" + raw[len("postgres://") :]
    return raw


def mask_dsn(dsn: str) -> str:
    """Masks password in a PostgreSQL connection URI for safe diagnostics output."""
    try:
        parsed = urlsplit(dsn)
        if parsed.password is None:
            return dsn
        netloc = parsed.hostname or ""
        if parsed.port:
            netloc = f"{netloc}:{parsed.port}"
        if parsed.username:
            netloc = f"{parsed.username}:***@{netloc}"
        return urlunsplit(
            (parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment)
        )
    except Exception:
        return "postgresql+asyncpg://***"


# Compatibility alias
_mask_dsn = mask_dsn


def is_unique_violation(exc: BaseException) -> bool:
    """Returns True when an exception represents PostgreSQL SQLSTATE 23505."""
    if not isinstance(exc, IntegrityError):
        return False
    orig = getattr(exc, "orig", None)
    if orig is None:
        return False
    sqlstate = getattr(orig, "sqlstate", None) or getattr(orig, "pgcode", None)
    if sqlstate == "23505":
        return True
    return type(orig).__name__ == "UniqueViolationError"


def get_async_engine(dsn: str | None = None) -> AsyncEngine:
    """Returns the centralized AsyncEngine for the active event loop and DSN."""
    url = to_sqlalchemy_async_url(dsn)
    loop = asyncio.get_running_loop()
    loop_engines = _engines_by_loop.get(loop)
    if loop_engines is None:
        loop_engines = {}
        _engines_by_loop[loop] = loop_engines
    engine = loop_engines.get(url)
    if engine is None:
        settings = get_settings()
        pool_size = max(1, settings.DB_POOL_MIN_SIZE)
        max_overflow = max(0, settings.DB_POOL_MAX_SIZE - pool_size)
        engine = create_async_engine(
            url,
            pool_pre_ping=True,
            pool_size=pool_size,
            max_overflow=max_overflow,
            pool_timeout=settings.DB_POOL_TIMEOUT,
            pool_recycle=settings.DB_POOL_RECYCLE,
            echo=settings.DB_ECHO,
        )
        loop_engines[url] = engine
    return engine


def get_session_factory(dsn: str | None = None) -> async_sessionmaker[AsyncSession]:
    """Returns the cached async_sessionmaker for the active event loop and DSN."""
    url = to_sqlalchemy_async_url(dsn)
    loop = asyncio.get_running_loop()
    loop_makers = _sessionmakers_by_loop.get(loop)
    if loop_makers is None:
        loop_makers = {}
        _sessionmakers_by_loop[loop] = loop_makers
    maker = loop_makers.get(url)
    if maker is None:
        maker = async_sessionmaker(
            bind=get_async_engine(url),
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=False,
        )
        loop_makers[url] = maker
    return maker


@asynccontextmanager
async def get_session_context(
    dsn: str | None = None,
) -> AsyncIterator[AsyncSession]:
    """Provides an AsyncSession for an independent unit of work with auto-rollback on error."""
    factory = get_session_factory(dsn)
    async with factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding one AsyncSession per request."""
    factory = get_session_factory()
    async with factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def dispose_engines(dsn: str | None = None) -> None:
    """Disposes AsyncEngine(s) bound to the current event loop cleanly."""
    loop = asyncio.get_running_loop()
    loop_engines = _engines_by_loop.get(loop)
    loop_makers = _sessionmakers_by_loop.get(loop)
    if not loop_engines:
        return
    if dsn is not None:
        url = to_sqlalchemy_async_url(dsn)
        engine = loop_engines.pop(url, None)
        if loop_makers is not None:
            loop_makers.pop(url, None)
        if engine is not None:
            await engine.dispose()
        return
    engines = list(loop_engines.values())
    loop_engines.clear()
    if loop_makers is not None:
        loop_makers.clear()
    for engine in engines:
        await engine.dispose()


async def notify_settings_updated(payload: str, dsn: str | None = None) -> None:
    """Emits a PostgreSQL NOTIFY event for settings changes."""
    async with get_session_context(dsn) as session:
        await session.execute(
            text("SELECT pg_notify('settings_updated', :payload)"),
            {"payload": payload},
        )
        await session.commit()


def _get_init_lock() -> asyncio.Lock:
    loop = asyncio.get_running_loop()
    lock = _init_locks_by_loop.get(loop)
    if lock is None:
        lock = asyncio.Lock()
        _init_locks_by_loop[loop] = lock
    return lock


async def _run_init_db_locked(dsn: str) -> None:
    from . import migrations

    await migrations._init_db_locked(dsn)


async def ensure_db_initialized(dsn: str | None = None) -> None:
    """Initializes the database schema once per DSN in the current process."""
    target_dsn = to_sqlalchemy_async_url(dsn)
    if target_dsn in _initialized_dsns:
        return
    async with _get_init_lock():
        if target_dsn in _initialized_dsns:
            return
        await _run_init_db_locked(target_dsn)


async def init_db(dsn: str | None = None) -> None:
    """Initializes PostgreSQL normalized schema tables, triggers, indexes, and master seeds."""
    target_dsn = to_sqlalchemy_async_url(dsn)
    async with _get_init_lock():
        await _run_init_db_locked(target_dsn)
