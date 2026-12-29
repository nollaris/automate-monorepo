"""PostgreSQL connection, DSN handling, and initialization guards."""

import atexit
import ipaddress
import os
import threading
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .. import config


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
    return config.DATABASE_URL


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

_pools_lock = threading.Lock()
_pools: dict[str, ConnectionPool[Any]] = {}
_POOL_MIN_SIZE = int(os.getenv("DB_POOL_MIN_SIZE", "1"))
_POOL_MAX_SIZE = int(os.getenv("DB_POOL_MAX_SIZE", "10"))


class _PooledConnection(psycopg.Connection[Any]):
    """Connection subclass that cleanly rolls back implicit read transactions before pool return."""

    def close(self) -> None:
        if (
            not self.closed
            and getattr(self, "_pool", None) is not None
            and self.pgconn.transaction_status
            in (
                psycopg.pq.TransactionStatus.INTRANS,
                psycopg.pq.TransactionStatus.INERROR,
            )
        ):
            self.rollback()
        super().close()


def _get_pool(dsn: str) -> ConnectionPool[_PooledConnection]:
    """Returns or lazily initializes a thread-safe ConnectionPool for the given DSN."""
    pool = _pools.get(dsn)
    if pool is not None:
        return pool
    with _pools_lock:
        pool = _pools.get(dsn)
        if pool is None:
            pool = ConnectionPool(
                conninfo=dsn,
                connection_class=_PooledConnection,
                min_size=_POOL_MIN_SIZE,
                max_size=_POOL_MAX_SIZE,
                open=True,
                close_returns=True,
                kwargs={"row_factory": _pg_dict_row, "connect_timeout": 30},
            )
            _pools[dsn] = pool
    return pool


def close_db_pools() -> None:
    """Closes all open connection pools cleanly on process/app shutdown."""
    with _pools_lock:
        pools = list(_pools.values())
        _pools.clear()
    for pool in pools:
        try:
            pool.close()
        except Exception:
            pass


atexit.register(close_db_pools)


def get_db_connection(dsn: str | None = None) -> psycopg.Connection[Any]:
    """Borrows a pooled PostgreSQL connection (conn.close() returns it to the pool)."""
    target_dsn = _resolve_dsn(dsn)
    return _get_pool(target_dsn).getconn()


def notify_settings_updated(payload: str) -> None:
    """Emits a PostgreSQL NOTIFY event for settings changes."""
    conn = get_db_connection()
    try:
        conn.execute("SELECT pg_notify('settings_updated', %s)", (payload,))
        conn.commit()
    finally:
        conn.close()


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
