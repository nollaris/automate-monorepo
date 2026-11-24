"""PostgreSQL connection, DSN handling, and initialization guards."""

import ipaddress
import threading
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg.rows import dict_row

from ..config import DATABASE_URL


def _pg_dict_row(cursor: psycopg.Cursor[Any]):
    """Row factory that normalizes datetime, UUID, and INET values to clean JSON primitives."""
    base_maker = dict_row(cursor)

    def make_row(values: Sequence[Any]) -> dict[str, Any]:
        row = base_maker(values)
        for key, value in row.items():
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
        return row

    return make_row


def _resolve_dsn(dsn: str | None = None) -> str:
    if dsn:
        if not dsn.startswith(("postgresql://", "postgres://")):
            raise ValueError(
                "Only PostgreSQL DSNs (postgresql:// or postgres://) are supported."
            )
        return dsn
    return DATABASE_URL


def _mask_dsn(dsn: str) -> str:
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
        return "postgresql://***"


_INIT_DB_ADVISORY_LOCK_KEY = 0x4155544F_494E4954  # "AUTOINIT"
_init_db_lock = threading.Lock()
_initialized_dsns: set[str] = set()


def get_db_connection(dsn: str | None = None) -> psycopg.Connection[Any]:
    target_dsn = _resolve_dsn(dsn)
    return psycopg.connect(target_dsn, row_factory=_pg_dict_row, connect_timeout=30)


def _run_init_db_locked(dsn: str) -> None:
    from . import migrations

    migrations._init_db_locked(dsn)


def ensure_db_initialized(dsn: str | None = None) -> None:
    """Initializes the database schema once per DSN in the current process."""
    target_dsn = _resolve_dsn(dsn)
    if target_dsn in _initialized_dsns:
        return
    with _init_db_lock:
        if target_dsn in _initialized_dsns:
            return
        _run_init_db_locked(target_dsn)


def init_db(dsn: str | None = None) -> None:
    """Initializes PostgreSQL 18 normalized schema tables, triggers, indexes, and master seeds."""
    target_dsn = _resolve_dsn(dsn)
    with _init_db_lock:
        _run_init_db_locked(target_dsn)
