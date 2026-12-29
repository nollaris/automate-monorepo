"""Tests for the PostgreSQL durable sync queue and dedicated async worker."""

import asyncio
import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app import database as db
from app.db.engine import get_session_context, is_unique_violation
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


async def test_enqueue_encrypts_password_and_enforces_cap(auth_headers):
    for i in range(5):
        job = await sync_queue.enqueue(
            scope="paolo",
            source="manual",
            triggered_by="admin",
            portal_username="portal-user",
            password=f"secret-{i}",
            max_queued=5,
        )
        assert job["status"] == "queued"
        assert job["queue_position"] == i + 1

    async with get_session_context() as session:
        rows = (
            (
                await session.execute(
                    text(
                        "SELECT encrypted_password FROM public.sync_history WHERE status = 'queued'"
                    )
                )
            )
            .mappings()
            .all()
        )
        assert len(rows) == 5
        for idx, row in enumerate(rows):
            assert row["encrypted_password"] is not None
            assert f"secret-{idx}" not in row["encrypted_password"]

    with pytest.raises(QueueFullError):
        await sync_queue.enqueue(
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


async def test_claim_next_concurrent_and_nulls_password():
    job = await sync_queue.enqueue(
        scope="all",
        source="manual",
        triggered_by="admin",
        portal_username="portal-user",
        password="top-secret-password",
    )

    results = await asyncio.gather(
        sync_queue.claim_next("worker-a"),
        sync_queue.claim_next("worker-b"),
    )

    winners = [r for r in results if r is not None]
    assert len(winners) == 1
    assert str(winners[0]["id"]) == job["id"]

    async with get_session_context() as session:
        row = (
            (
                await session.execute(
                    text(
                        "SELECT status, encrypted_password FROM public.sync_history WHERE id = CAST(:job_id AS uuid)"
                    ),
                    {"job_id": job["id"]},
                )
            )
            .mappings()
            .one()
        )
        assert row["status"] == "running"
        assert row["encrypted_password"] is None


async def test_single_running_unique_index_prevents_two_running_rows():
    j1 = await sync_queue.enqueue(scope="paolo", source="manual", password="p1")
    j2 = await sync_queue.enqueue(scope="phyathai", source="manual", password="p2")
    assert await sync_queue.claim_next("worker-1") is not None

    async with get_session_context() as session:
        with pytest.raises(IntegrityError) as exc_info:
            await session.execute(
                text(
                    "UPDATE public.sync_history SET status = 'running' WHERE id = CAST(:job_id AS uuid)"
                ),
                {"job_id": j2["id"]},
            )
        assert is_unique_violation(exc_info.value)
        await session.rollback()
    assert j1["id"] != j2["id"]


async def test_auto_sync_dedupe_and_scheduler_tick():
    await db.upsert_auto_sync_settings(
        enabled=True,
        scope="paolo",
        interval_minutes=15,
        portal_username="auto-user",
        portal_password="auto-password",
    )
    scheduler = AutoSyncScheduler()
    assert await scheduler.tick() is True
    assert await scheduler.tick() is False

    with pytest.raises(DuplicateAutoJobError):
        await sync_queue.enqueue(
            scope="all",
            source="auto",
            triggered_by="auto-sync",
            portal_username="auto-user",
            password="auto-password",
        )


async def test_cancel_queued_and_running_jobs(auth_headers):
    q_job = await sync_queue.enqueue(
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

    async with get_session_context() as session:
        row = (
            (
                await session.execute(
                    text(
                        "SELECT encrypted_password FROM public.sync_history WHERE id = CAST(:job_id AS uuid)"
                    ),
                    {"job_id": q_job["id"]},
                )
            )
            .mappings()
            .one()
        )
        assert row["encrypted_password"] is None


async def test_recover_stale_and_late_finish_guard():
    job = await sync_queue.enqueue(
        scope="paolo",
        source="manual",
        triggered_by="admin",
        portal_username="u",
        password="p",
    )
    claimed = await sync_queue.claim_next("dead-worker")
    assert claimed is not None

    async with get_session_context() as session:
        await session.execute(
            text(
                """
                UPDATE public.sync_history
                SET heartbeat_at = CURRENT_TIMESTAMP - INTERVAL '120 seconds'
                WHERE id = CAST(:job_id AS uuid)
                """
            ),
            {"job_id": job["id"]},
        )
        await session.commit()

    recovered = await sync_queue.recover_stale(90)
    assert recovered == 1

    assert (
        await sync_queue.finish(
            job["id"],
            "dead-worker",
            status="completed",
            progress=100,
            message="late",
        )
        is False
    )

    fetched = await sync_queue.get(job["id"])
    assert fetched is not None
    assert fetched["status"] == "error"
    assert fetched["error"] == "worker lost"


async def test_logs_capped_at_300_and_queue_endpoint(auth_headers):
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
        job = await sync_queue.enqueue(
            scope="paolo",
            source="manual",
            triggered_by="admin",
            portal_username="u",
            password="p",
        )
        claimed = await sync_queue.claim_next("worker-logs")
        assert claimed is not None
        assert await run_claimed_job(claimed, "worker-logs") == "completed"

    fetched = await sync_queue.get(job["id"])
    assert fetched is not None
    assert len(fetched["logs"]) == 300
    assert fetched["log_total"] == 321

    q_res = client.get("/api/v1/sync/queue", headers=auth_headers)
    assert q_res.status_code == 200
    assert q_res.json()["data"]["counts"]["completed"] >= 1
