"""
Concurrency and initialization tests for app.database.

Verifies that:
1. ensure_db_initialized() runs schema initialization at most once per DSN in-process,
   even under concurrent cold-start calls from multiple threads.
2. Concurrent save_or_update_batch(), get_all_records(), and init_db() calls across
   multiple threads do not raise PostgreSQL "tuple concurrently updated" errors.
"""

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import pytest

from app import database as db
from app.db import migrations
from app.db import requests as db_requests


def test_ensure_db_initialized_runs_once_per_dsn_concurrently():
    """Concurrent ensure_db_initialized calls for the same DSN only invoke _init_db_locked once."""
    fake_dsn = "postgresql://user:pass@localhost:5432/unit_test_once_guard"
    call_count = 0
    count_lock = threading.Lock()
    start_barrier = threading.Barrier(8)

    def fake_init_locked(dsn: str) -> None:
        nonlocal call_count
        # Simulate slow DDL to maximize contention if locking were missing
        time.sleep(0.05)
        with count_lock:
            call_count += 1
        db._initialized_dsns.add(dsn)

    db._initialized_dsns.discard(fake_dsn)
    try:
        with patch.object(migrations, "_init_db_locked", side_effect=fake_init_locked):

            def worker():
                start_barrier.wait(timeout=5)
                db.ensure_db_initialized(fake_dsn)

            with ThreadPoolExecutor(max_workers=8) as pool:
                futures = [pool.submit(worker) for _ in range(8)]
                for f in futures:
                    f.result()

        assert call_count == 1
    finally:
        db._initialized_dsns.discard(fake_dsn)


def test_concurrent_sync_saves_and_reads_no_tuple_concurrently_updated(
    isolated_postgres_db,
):
    """
    Simulates syncing multiple items while concurrent API reads and init_db() calls run.
    Ensures PostgreSQL never raises "tuple concurrently updated".
    """
    dsn = isolated_postgres_db
    errors: list[Exception] = []
    errors_lock = threading.Lock()

    def save_worker(idx: int) -> None:
        try:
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
                saved = db.save_or_update_batch([record], dsn=dsn)
                assert saved == 1
        except Exception as exc:
            with errors_lock:
                errors.append(exc)

    def reader_worker() -> None:
        try:
            for _ in range(5):
                db.get_all_records(dsn=dsn)
        except Exception as exc:
            with errors_lock:
                errors.append(exc)

    def init_worker() -> None:
        try:
            for _ in range(3):
                db.init_db(dsn=dsn)
        except Exception as exc:
            with errors_lock:
                errors.append(exc)

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [
            *(pool.submit(save_worker, i) for i in range(4)),
            *(pool.submit(reader_worker) for _ in range(2)),
            *(pool.submit(init_worker) for _ in range(2)),
        ]
        for f in futures:
            f.result()

    assert errors == []


def test_save_or_update_batch_is_atomic_on_error(isolated_postgres_db, monkeypatch):
    dsn = isolated_postgres_db
    original_fn = db_requests._save_or_update_record_in_tx
    calls = 0

    def fail_on_second(cursor, record):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("simulated mid-batch failure")
        return original_fn(cursor, record)

    monkeypatch.setattr(db_requests, "_save_or_update_record_in_tx", fail_on_second)

    records = [
        {"Ref No": "ATOMIC-26-0001", "ชื่อผู้ขอ (ภาษาไทย)": "คนที่หนึ่ง"},
        {"Ref No": "ATOMIC-26-0002", "ชื่อผู้ขอ (ภาษาไทย)": "คนที่สอง"},
    ]
    with pytest.raises(RuntimeError, match="simulated mid-batch failure"):
        db.save_or_update_batch(records, dsn=dsn)

    assert db.get_record_by_ref_no("ATOMIC-26-0001", dsn=dsn) is None
    assert db.get_record_by_ref_no("ATOMIC-26-0002", dsn=dsn) is None
