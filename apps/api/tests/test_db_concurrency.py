"""Async concurrency and initialization tests for app.database."""

import asyncio
from unittest.mock import patch

import pytest

from app import database as db
from app.db import migrations
from app.db import requests as db_requests
from app.db.engine import to_sqlalchemy_async_url


async def test_ensure_db_initialized_runs_once_per_dsn_concurrently():
    """Concurrent ensure_db_initialized calls for the same DSN only invoke _init_db_locked once."""
    fake_dsn = "postgresql://user:pass@localhost:5432/unit_test_once_guard"
    norm_dsn = to_sqlalchemy_async_url(fake_dsn)
    call_count = 0

    async def fake_init_locked(dsn: str) -> None:
        nonlocal call_count
        await asyncio.sleep(0.05)
        call_count += 1
        db._initialized_dsns.add(dsn)

    db._initialized_dsns.discard(norm_dsn)
    try:
        with patch.object(migrations, "_init_db_locked", side_effect=fake_init_locked):
            await asyncio.gather(
                *(db.ensure_db_initialized(fake_dsn) for _ in range(8))
            )
        assert call_count == 1
    finally:
        db._initialized_dsns.discard(norm_dsn)


async def test_concurrent_sync_saves_and_reads_no_tuple_concurrently_updated(
    isolated_postgres_db,
):
    dsn = isolated_postgres_db

    async def save_worker(idx: int) -> None:
        for item in range(5):
            record = {
                "Ref No": f"CONC-26-{idx:02d}-{item:02d}",
                "ประเภทการขอ": "ขอผู้ใช้งานใหม่",
                "ชื่อผู้ขอ (ภาษาไทย)": f"ทดสอบ ระบบ {idx}-{item}",
                "ชื่อผู้ขอ (ภาษาอังกฤษ)": f"Test User {idx}-{item}",
                "รหัสพนักงานผู้ขอ": f"99{idx:02d}{item:02d}",
                "โรงพยาบาล": "โรงพยาบาลเปาโล พหลโยธิน",
                "Domain Phyathai (AD)": "ต้องการ",
            }
            saved = await db.save_or_update_batch([record], dsn=dsn)
            assert saved == 1

    async def reader_worker() -> None:
        for _ in range(5):
            await db.get_all_records(dsn=dsn)

    async def init_worker() -> None:
        for _ in range(3):
            await db.init_db(dsn=dsn)

    await asyncio.gather(
        *(save_worker(i) for i in range(4)),
        *(reader_worker() for _ in range(2)),
        *(init_worker() for _ in range(2)),
    )


async def test_save_or_update_batch_is_atomic_on_error(
    isolated_postgres_db, monkeypatch
):
    dsn = isolated_postgres_db
    original_fn = db_requests._save_or_update_record_in_tx
    calls = 0

    async def fail_on_second(session, record):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("simulated mid-batch failure")
        return await original_fn(session, record)

    monkeypatch.setattr(db_requests, "_save_or_update_record_in_tx", fail_on_second)

    records = [
        {"Ref No": "ATOMIC-26-0001", "ชื่อผู้ขอ (ภาษาไทย)": "คนที่หนึ่ง"},
        {"Ref No": "ATOMIC-26-0002", "ชื่อผู้ขอ (ภาษาไทย)": "คนที่สอง"},
    ]
    with pytest.raises(RuntimeError, match="simulated mid-batch failure"):
        await db.save_or_update_batch(records, dsn=dsn)

    assert await db.get_record_by_ref_no("ATOMIC-26-0001", dsn=dsn) is None
    assert await db.get_record_by_ref_no("ATOMIC-26-0002", dsn=dsn) is None
