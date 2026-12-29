"""
Pytest configuration and PostgreSQL database isolation for apps/api tests.

Strictly requires TEST_DATABASE_URL to point to a dedicated, reachable PostgreSQL
test database (never falls back to DATABASE_URL).
"""

import asyncio
import os

# Ensure required test secrets exist before importing app modules (even without .env)
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-32-bytes-minimum")
os.environ.setdefault("DATABASE_PASSWORD", "test-postgres-password")
os.environ.setdefault("ADMIN_PASSWORD", "Admin@Automate2026")

import asyncpg
import pytest

from app import database as db
from app import seed
from app.core.rate_limit import reset_rate_limits
from app.db.engine import dispose_engines, to_asyncpg_url

_PG_CHECKED_DSN: str | None = None


async def _check_pg_connection(dsn: str) -> None:
    conn = await asyncpg.connect(to_asyncpg_url(dsn), timeout=3)
    await conn.close()


def _require_postgres_test_dsn() -> str:
    global _PG_CHECKED_DSN
    test_dsn = (os.environ.get("TEST_DATABASE_URL") or "").strip()
    if not test_dsn or not test_dsn.startswith(
        ("postgresql://", "postgres://", "postgresql+asyncpg://")
    ):
        raise RuntimeError(
            "TEST_DATABASE_URL must be set to a PostgreSQL connection URI "
            "(e.g. postgresql+asyncpg://automate:password@localhost:5432/automate_test) "
            "before running pytest. Tests never fall back to DATABASE_URL."
        )

    if _PG_CHECKED_DSN != test_dsn:
        try:
            asyncio.run(_check_pg_connection(test_dsn))
        except Exception as exc:
            raise RuntimeError(
                f"Unable to connect to PostgreSQL test database at TEST_DATABASE_URL: {exc}"
            ) from exc
        _PG_CHECKED_DSN = test_dsn

    return test_dsn


async def _reset_and_init(test_dsn: str, *, with_users: bool) -> None:
    try:
        await seed.reset_database(test_dsn)
        await db.init_db(test_dsn)
        if with_users:
            await seed.seed_default_users(test_dsn, quiet=True)
    finally:
        await dispose_engines(test_dsn)


@pytest.fixture
def migrated_postgres_db(monkeypatch: pytest.MonkeyPatch):
    """Provides a clean PostgreSQL database with schema/migrations only (no default users)."""
    test_dsn = _require_postgres_test_dsn()

    monkeypatch.setattr("app.config.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.database.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.seed.DATABASE_URL", test_dsn)

    asyncio.run(_reset_and_init(test_dsn, with_users=False))
    yield test_dsn


@pytest.fixture
def seeded_postgres_db(migrated_postgres_db: str):
    """Provides a migrated PostgreSQL database with default operator/audit users seeded."""

    async def _seed() -> None:
        try:
            await seed.seed_default_users(migrated_postgres_db, quiet=True)
        finally:
            await dispose_engines(migrated_postgres_db)

    asyncio.run(_seed())
    yield migrated_postgres_db


@pytest.fixture(autouse=True)
def isolated_postgres_db(monkeypatch: pytest.MonkeyPatch):
    """Provides an isolated PostgreSQL database and seeded default users for every test."""
    test_dsn = _require_postgres_test_dsn()

    monkeypatch.setattr("app.config.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.database.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.seed.DATABASE_URL", test_dsn)

    asyncio.run(_reset_and_init(test_dsn, with_users=True))
    reset_rate_limits()
    yield test_dsn
    reset_rate_limits()
