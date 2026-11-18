"""
Pytest configuration and PostgreSQL database isolation for apps/api tests.

Strictly requires TEST_DATABASE_URL to point to a dedicated, reachable PostgreSQL
test database (never falls back to DATABASE_URL).
"""

import os

# Ensure required test secrets exist before importing app modules (even without .env)
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-32-bytes-minimum")
os.environ.setdefault("DATABASE_PASSWORD", "test-postgres-password")
os.environ.setdefault("ADMIN_PASSWORD", "Admin@Automate2026")

import psycopg
import pytest

from app import database as db
from app import seed

_PG_CHECKED_DSN: str | None = None


def _require_postgres_test_dsn() -> str:
    global _PG_CHECKED_DSN
    test_dsn = (os.environ.get("TEST_DATABASE_URL") or "").strip()
    if not test_dsn or not test_dsn.startswith(("postgresql://", "postgres://")):
        raise RuntimeError(
            "TEST_DATABASE_URL must be set to a PostgreSQL connection URI "
            "(e.g. postgresql://automate:password@localhost:5432/automate_test) "
            "before running pytest. Tests never fall back to DATABASE_URL."
        )

    if _PG_CHECKED_DSN != test_dsn:
        try:
            conn = psycopg.connect(test_dsn, connect_timeout=3)
            conn.close()
        except Exception as exc:
            raise RuntimeError(
                f"Unable to connect to PostgreSQL test database at TEST_DATABASE_URL: {exc}"
            ) from exc
        _PG_CHECKED_DSN = test_dsn

    return test_dsn


@pytest.fixture(autouse=True)
def isolated_postgres_db(monkeypatch: pytest.MonkeyPatch):
    """Provides an isolated PostgreSQL database and seeded default users for every test."""
    test_dsn = _require_postgres_test_dsn()

    monkeypatch.setattr("app.config.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.database.DATABASE_URL", test_dsn)
    monkeypatch.setattr("app.seed.DATABASE_URL", test_dsn)

    seed.reset_database(test_dsn)
    db.init_db(test_dsn)
    seed.seed_default_users(test_dsn, quiet=True)
    yield test_dsn
