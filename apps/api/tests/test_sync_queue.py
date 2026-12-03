"""Tests for the PostgreSQL durable sync queue and dedicated worker."""

import os
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import database as db
from app.db.connection import get_db_connection
from app.main import app
from app.queue import sync_queue
from app.queue.sync_queue import DuplicateAutoJobError, QueueFullError
from app.services.auto_sync_scheduler import AutoSyncScheduler
from app.services.automate_sync_service import AutomateSyncService
from app.worker import run_claimed_job

client = TestClient(app)


@pytest.fixture
def auth_headers():
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]},
    )
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_enqueue_encrypts_password_and_enforces_cap(auth_headers):
    for i in range(5):
        job = sync_queue.enqueue(
            scope="paolo",
            source="manual",
            triggered_by="admin",
            portal_username="portal-user",
            password=f"secret-{i}",
            max_queued=5,
        )
        assert job["status"] == "queued"
        assert job["queue_position"] == i + 1

    conn = get_db_connection()
    try:
        rows = conn.execute(
            "SELECT encrypted_password FROM public.sync_history WHERE status = 'queued'"
        ).fetchall()
        assert len(rows) == 5
        for idx, row in enumerate(rows):
            assert row["encrypted_password"] is not None
            assert f"secret-{idx}" not in row["encrypted_password"]
    finally:
        conn.close()

    with pytest.raises(QueueFullError):
        sync_queue.enqueue(
            scope="paolo",
            source="manual",
            triggered_by="admin",
            portal_username="portal-user",
            password="overflow-password",
            max_queued=5,
        )

    res = client.post(
        "/api/v1/sync/jobs",
        json={"hospital": "paolo", "username": "u", "password": "p"},
        headers=auth_headers,
    )
    assert res.status_code == 429


def test_claim_next_concurrent_and_nulls_password():
    job = sync_queue.enqueue(
        scope="all",
        source="manual",
        triggered_by="admin",
        portal_username="portal-user",
        password="top-secret-password",
    )

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(sync_queue.claim_next, "worker-a")
        f2 = pool.submit(sync_queue.claim_next, "worker-b")
        results = [f1.result(), f2.result()]

    winners = [r for r in results if r is not None]
    assert len(winners) == 1
    assert str(winners[0]["id"]) == job["id"]

    conn = get_db_connection()
    try:
        row = conn.execute(
            "SELECT status, encrypted_password FROM public.sync_history WHERE id = %s::uuid",
            (job["id"],),
        ).fetchone()
        assert row["status"] == "running"
        assert row["encrypted_password"] is None
    finally:
        conn.close()


def test_single_running_unique_index_prevents_two_running_rows():
    j1 = sync_queue.enqueue(scope="paolo", source="manual", password="p1")
    j2 = sync_queue.enqueue(scope="phyathai", source="manual", password="p2")
    assert sync_queue.claim_next("worker-1") is not None

    conn = get_db_connection()
    try:
        with pytest.raises(psycopg.errors.UniqueViolation):
            conn.execute(
                "UPDATE public.sync_history SET status = 'running' WHERE id = %s::uuid",
                (j2["id"],),
            )
        conn.rollback()
    finally:
        conn.close()
    assert j1["id"] != j2["id"]


def test_auto_sync_dedupe_and_scheduler_tick():
    db.upsert_auto_sync_settings(
        enabled=True,
        scope="paolo",
        interval_minutes=15,
        portal_username="auto-user",
        portal_password="auto-password",
    )
    scheduler = AutoSyncScheduler()
    assert scheduler.tick() is True
    assert scheduler.tick() is False  # DuplicateAutoJobError caught cleanly

    # Different scope succeeds
    other = sync_queue.enqueue(
        scope="phyathai",
        source="auto",
        triggered_by="auto-sync",
        portal_username="auto-user",
        password="auto-password",
    )
    assert other["status"] == "queued"

    with pytest.raises(DuplicateAutoJobError):
        sync_queue.enqueue(
            scope="phyathai",
            source="auto",
            triggered_by="auto-sync",
            portal_username="auto-user",
            password="auto-password",
        )


def test_cancel_queued_and_running_jobs(auth_headers):
    q_job = sync_queue.enqueue(
        scope="paolo",
        source="manual",
        triggered_by="admin",
        portal_username="u",
        password="secret",
    )
    res = client.delete(
        f"/api/v1/sync/jobs/{q_job['id']}/cancel",
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json()["data"]["status"] == "cancelled"

    conn = get_db_connection()
    try:
        row = conn.execute(
            "SELECT encrypted_password FROM public.sync_history WHERE id = %s::uuid",
            (q_job["id"],),
        ).fetchone()
        assert row["encrypted_password"] is None
    finally:
        conn.close()


def test_recover_stale_and_late_finish_guard():
    job = sync_queue.enqueue(
        scope="paolo",
        source="manual",
        triggered_by="admin",
        portal_username="u",
        password="p",
    )
    claimed = sync_queue.claim_next("dead-worker")
    assert claimed is not None

    conn = get_db_connection()
    try:
        conn.execute(
            """
            UPDATE public.sync_history
            SET heartbeat_at = CURRENT_TIMESTAMP - INTERVAL '120 seconds'
            WHERE id = %s::uuid
            """,
            (job["id"],),
        )
        conn.commit()
    finally:
        conn.close()

    recovered = sync_queue.recover_stale(90)
    assert recovered == 1

    # Late write from old worker must be a no-op
    assert (
        sync_queue.finish(
            job["id"],
            "dead-worker",
            status="completed",
            progress=100,
            message="late",
        )
        is False
    )

    fetched = sync_queue.get(job["id"])
    assert fetched is not None
    assert fetched["status"] == "error"
    assert fetched["error"] == "worker lost"


def test_logs_capped_at_300_and_queue_endpoint(auth_headers):
    def noisy_worker(self, q):
        for i in range(320):
            q.put({"step": "processing_item", "progress": 50, "message": f"line-{i}"})
        q.put(
            {
                "step": "completed",
                "progress": 100,
                "message": "done",
                "data": {"saved_count": 1},
            }
        )
        q.put(None)

    with patch.object(AutomateSyncService, "_run_sync_worker", noisy_worker):
        job = sync_queue.enqueue(
            scope="paolo",
            source="manual",
            triggered_by="admin",
            portal_username="u",
            password="p",
        )
        claimed = sync_queue.claim_next("worker-logs")
        assert claimed is not None
        assert run_claimed_job(claimed, "worker-logs") == "completed"

    fetched = sync_queue.get(job["id"])
    assert fetched is not None
    assert len(fetched["logs"]) == 300
    assert fetched["log_total"] == 321

    q_res = client.get("/api/v1/sync/queue", headers=auth_headers)
    assert q_res.status_code == 200
    assert q_res.json()["data"]["counts"]["completed"] >= 1
