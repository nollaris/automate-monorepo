"""
Pytest configuration and database isolation for apps/api tests.

Probes whether a live PostgreSQL instance is reachable on TEST_DATABASE_URL /
DATABASE_URL. When PostgreSQL is available, tests run directly against it with
schema reset per test. When PostgreSQL is unreachable locally, psycopg.connect is
adapted to an isolated per-test SQLite harness that supports the PostgreSQL SQL
dialect used across app.database, app.seed, and app.migrate.
"""

import os
import re
import sqlite3
from pathlib import Path
from typing import Any

# Ensure required test secrets exist before importing app modules (even without .env)
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-32-bytes-minimum")
os.environ.setdefault("POSTGRES_PASSWORD", "test-postgres-password")
os.environ.setdefault("ADMIN_PASSWORD", "Admin@Automate2026")

import psycopg
import pytest

from app import database as db
from app import seed

_REAL_PSYCOPG_CONNECT = psycopg.connect
_PG_REACHABILITY_CACHE: dict[str, bool] = {}


def _can_connect_postgres(dsn: str) -> bool:
    if not dsn or not dsn.startswith(("postgresql://", "postgres://")):
        return False
    if dsn in _PG_REACHABILITY_CACHE:
        return _PG_REACHABILITY_CACHE[dsn]
    try:
        conn = _REAL_PSYCOPG_CONNECT(dsn, connect_timeout=1)
        conn.close()
        _PG_REACHABILITY_CACHE[dsn] = True
    except Exception:
        _PG_REACHABILITY_CACHE[dsn] = False
    return _PG_REACHABILITY_CACHE[dsn]


class _CompatCursor:
    """Translates PostgreSQL statements used by the app to SQLite for offline tests."""

    def __init__(self, raw_conn: sqlite3.Connection) -> None:
        self._conn = raw_conn
        self._cur = raw_conn.cursor()

    @property
    def rowcount(self) -> int:
        return self._cur.rowcount

    @property
    def description(self) -> Any:
        return self._cur.description

    def _translate_sql(self, sql: str, params: Any) -> tuple[str, Any]:
        # Handle PostgreSQL-specific diagnostic and sequence statements
        if re.search(r"pg_database_size\s*\(", sql, re.I):
            return "SELECT 4096 AS size_bytes", None

        if re.search(r"pg_get_serial_sequence\s*\(", sql, re.I) and re.search(
            r"SELECT\s+setval\s*\(", sql, re.I
        ):
            return "SELECT 1 AS setval", None

        # Handle ALTER TABLE ... ADD COLUMN IF NOT EXISTS
        alter_match = re.match(
            r"^\s*ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+(\w+)\s+(.+?)\s*$",
            sql,
            re.I | re.S,
        )
        if alter_match:
            table_name, col_name, col_def = alter_match.groups()
            self._cur.execute(f"PRAGMA table_info({table_name})")
            existing_cols = {r[1] for r in self._cur.fetchall()}
            if col_name in existing_cols:
                return "SELECT 1", None
            return f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}", None

        # Handle TRUNCATE TABLE ... RESTART IDENTITY CASCADE
        trunc_match = re.match(
            r"^\s*TRUNCATE\s+TABLE\s+(\w+)\s+RESTART\s+IDENTITY(?:\s+CASCADE)?\s*$",
            sql,
            re.I,
        )
        if trunc_match:
            table_name = trunc_match.group(1)
            self._cur.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='sqlite_sequence'"
            )
            if self._cur.fetchone():
                self._cur.execute(
                    "DELETE FROM sqlite_sequence WHERE name = ?", (table_name,)
                )
            return f"DELETE FROM {table_name}", None

        translated = sql
        translated = re.sub(
            r"\bSERIAL\s+PRIMARY\s+KEY\b",
            "INTEGER PRIMARY KEY AUTOINCREMENT",
            translated,
            flags=re.I,
        )
        translated = re.sub(
            r"\bDROP\s+TABLE\s+IF\s+EXISTS\s+(\w+)\s+CASCADE\b",
            r"DROP TABLE IF EXISTS \1",
            translated,
            flags=re.I,
        )
        translated = re.sub(
            r"NOW\(\)\s*-\s*\(\s*%s\s*\*\s*INTERVAL\s+'1 day'\s*\)",
            "datetime('now', '-' || %s || ' days')",
            translated,
            flags=re.I,
        )
        translated = translated.replace("%s", "?")
        return translated, params

    def execute(self, sql: str, params: Any = None) -> "_CompatCursor":
        translated_sql, translated_params = self._translate_sql(sql, params)
        if translated_params is None:
            self._cur.execute(translated_sql)
        else:
            self._cur.execute(translated_sql, translated_params)
        return self

    def fetchone(self) -> dict[str, Any] | None:
        row = self._cur.fetchone()
        return dict(row) if row is not None else None

    def fetchall(self) -> list[dict[str, Any]]:
        rows = self._cur.fetchall()
        return [dict(r) for r in rows]


class _CompatConnection:
    """Minimal psycopg.Connection-compatible wrapper backed by SQLite for offline tests."""

    def __init__(self, sqlite_file: Path) -> None:
        self._conn = sqlite3.connect(str(sqlite_file), timeout=30.0)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")

    def cursor(self) -> _CompatCursor:
        return _CompatCursor(self._conn)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()

    def __enter__(self) -> "_CompatConnection":
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        if exc_type is not None:
            self.rollback()
        else:
            self.commit()
        self.close()


@pytest.fixture(autouse=True)
def isolated_postgres_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Provides an isolated database and seeded default users for every test."""
    test_dsn = os.environ.get("TEST_DATABASE_URL") or db.DATABASE_URL

    if _can_connect_postgres(test_dsn):
        monkeypatch.setattr("app.config.DATABASE_URL", test_dsn)
        monkeypatch.setattr("app.config.DB_PATH", test_dsn)
        monkeypatch.setattr("app.database.DATABASE_URL", test_dsn)
        monkeypatch.setattr("app.database.DB_PATH", test_dsn)
        monkeypatch.setattr("app.migrate.DATABASE_URL", test_dsn)
        monkeypatch.setattr("app.seed.DATABASE_URL", test_dsn)
        seed.reset_database(test_dsn)
        db.init_db(test_dsn)
        seed.seed_default_users(test_dsn, quiet=True)
        yield test_dsn
        return

    # Offline fallback harness when no PostgreSQL server is running
    dsn_files: dict[str, Path] = {}
    counter = 0

    def _compat_connect(dsn: str, *args: Any, **kwargs: Any) -> _CompatConnection:
        nonlocal counter
        key = str(dsn)
        if key not in dsn_files:
            counter += 1
            dsn_files[key] = tmp_path / f"pg_harness_{counter}.sqlite"
        return _CompatConnection(dsn_files[key])

    monkeypatch.setattr("psycopg.connect", _compat_connect)
    monkeypatch.setattr("app.database.psycopg.connect", _compat_connect)

    default_dsn = "postgresql://automate:automate@localhost:5432/test_automate"
    monkeypatch.setattr("app.config.DATABASE_URL", default_dsn)
    monkeypatch.setattr("app.config.DB_PATH", default_dsn)
    monkeypatch.setattr("app.database.DATABASE_URL", default_dsn)
    monkeypatch.setattr("app.database.DB_PATH", default_dsn)
    monkeypatch.setattr("app.migrate.DATABASE_URL", default_dsn)
    monkeypatch.setattr("app.seed.DATABASE_URL", default_dsn)
    monkeypatch.setattr("app.config.AUTO_MIGRATE_SQLITE", False)

    db.init_db(default_dsn)
    seed.seed_default_users(default_dsn, quiet=True)
    yield default_dsn
