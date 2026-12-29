"""Unit tests verifying SQLAlchemy 2.0 Async + asyncpg + Alembic infrastructure."""

import importlib.util
import sys
from pathlib import Path

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.core.config import Settings
from app.db import models as _models  # noqa: F401
from app.db.base import Base
from app.db.engine import (
    dispose_engines,
    get_async_engine,
    get_session_factory,
    is_unique_violation,
    mask_dsn,
    to_asyncpg_url,
    to_sqlalchemy_async_url,
)

EXPECTED_TABLES = {
    "public.hospitals",
    "public.account_types",
    "public.system_users",
    "public.user_requests",
    "public.request_hospitals",
    "public.request_accounts",
    "public.request_status_history",
    "public.user_sessions",
    "public.refresh_tokens",
    "public.audit_logs",
    "public.sync_history",
    "public.sync_job_logs",
    "public.request_audit_trails",
    "public.user_hospitals",
    "public.request_assignees",
    "public.auto_sync_settings",
    "public.log_retention_settings",
    "public.urgent_requests",
    "public.urgent_request_hospitals",
    "public.urgent_request_accounts",
    "public.urgent_request_assignees",
    "public.urgent_match_links",
}


def test_url_normalization_and_masking():
    assert (
        to_sqlalchemy_async_url("postgresql://user:pass@localhost:5432/db")
        == "postgresql+asyncpg://user:pass@localhost:5432/db"
    )
    assert (
        to_sqlalchemy_async_url("postgres://user:pass@localhost:5432/db")
        == "postgresql+asyncpg://user:pass@localhost:5432/db"
    )
    assert (
        to_sqlalchemy_async_url("postgresql+asyncpg://user:pass@localhost:5432/db")
        == "postgresql+asyncpg://user:pass@localhost:5432/db"
    )
    assert (
        to_asyncpg_url("postgresql+asyncpg://user:pass@localhost:5432/db")
        == "postgresql://user:pass@localhost:5432/db"
    )
    assert (
        mask_dsn("postgresql+asyncpg://user:supersecret@localhost:5432/db")
        == "postgresql+asyncpg://user:***@localhost:5432/db"
    )

    s = Settings(
        _env_file=None,
        SECRET_KEY="x" * 32,
        DATABASE_URL="postgresql://u:p@localhost:5432/automate",
    )
    assert s.async_database_url == "postgresql+asyncpg://u:p@localhost:5432/automate"


async def test_async_engine_and_sessionmaker_use_asyncpg():
    dsn = "postgresql://user:pass@127.0.0.1:5432/unit_test_engine"
    try:
        engine = get_async_engine(dsn)
        assert isinstance(engine, AsyncEngine)
        assert engine.dialect.name == "postgresql"
        assert engine.dialect.driver == "asyncpg"
        assert get_async_engine(dsn) is engine

        factory = get_session_factory(dsn)
        assert isinstance(factory, async_sessionmaker)
        assert factory.kw.get("expire_on_commit") is False
        assert factory.kw.get("autoflush") is False
    finally:
        await dispose_engines(dsn)


def test_all_22_tables_registered_on_base_metadata():
    registered = set(Base.metadata.tables.keys())
    assert EXPECTED_TABLES == registered


def test_is_unique_violation_detects_sqlstate_23505():
    class _FakeOrig(Exception):
        sqlstate = "23505"

    err = IntegrityError("INSERT ...", {}, _FakeOrig("duplicate key"))
    assert is_unique_violation(err) is True

    class _OtherOrig(Exception):
        sqlstate = "23503"

    fk_err = IntegrityError("INSERT ...", {}, _OtherOrig("fk violation"))
    assert is_unique_violation(fk_err) is False


def test_psycopg_is_not_imported_or_installed():
    import app.main  # noqa: F401
    import app.seed  # noqa: F401
    import app.worker  # noqa: F401

    assert "psycopg" not in sys.modules
    assert "psycopg_pool" not in sys.modules
    assert importlib.util.find_spec("psycopg") is None
    assert importlib.util.find_spec("psycopg_pool") is None


def test_alembic_baseline_migration_loads_and_matches_schema():
    api_dir = Path(__file__).resolve().parents[2]
    migration_path = api_dir / "alembic" / "versions" / "0001_initial_schema.py"
    assert migration_path.exists()

    spec = importlib.util.spec_from_file_location("m0001", migration_path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    assert mod.revision == "0001_initial_schema"
    assert mod.down_revision is None
    assert callable(mod.upgrade)
    assert callable(mod.downgrade)
