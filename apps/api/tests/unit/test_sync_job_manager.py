"""Direct async unit tests for SyncJobManager facade and sync_service."""

from unittest.mock import AsyncMock, patch

import pytest

from app.core.exceptions import NotFoundError, ValidationError
from app.services import sync_service
from app.services.sync_jobs import SyncJob, SyncJobManager, SyncJobStatus


async def test_sync_job_manager_delegates_to_async_queue():
    mgr = SyncJobManager()
    sample = {
        "id": "job-1",
        "scope": "all",
        "source": "manual",
        "status": "queued",
        "step": "queued",
        "progress": 0,
        "message": "Waiting...",
        "logs": [],
        "log_total": 0,
        "result": None,
        "error": None,
        "triggered_by": "admin",
        "created_at": 100.0,
        "finished_at": None,
        "queue_position": 1,
    }

    with (
        patch(
            "app.services.sync_jobs.sync_queue.enqueue",
            new=AsyncMock(return_value=sample),
        ) as mock_enq,
        patch(
            "app.services.sync_jobs.sync_queue.get", new=AsyncMock(return_value=sample)
        ) as mock_get,
        patch(
            "app.services.sync_jobs.sync_queue.request_cancel",
            new=AsyncMock(return_value={**sample, "status": "cancelled"}),
        ) as mock_cancel,
    ):
        started = await mgr.start(
            scope="all", username="u", password="p", triggered_by="admin"
        )
        assert isinstance(started, SyncJob)
        assert started.status == SyncJobStatus.QUEUED
        assert "password" not in started.to_dict()
        mock_enq.assert_awaited_once()

        fetched = await mgr.get("job-1")
        assert fetched is not None and fetched.id == "job-1"
        mock_get.assert_awaited_once()

        cancelled = await mgr.cancel("job-1")
        assert cancelled is not None and cancelled.status == SyncJobStatus.CANCELLED
        mock_cancel.assert_awaited_once()


async def test_sync_service_validation_and_not_found():
    actor = {"id": 1, "username": "admin", "role": "admin"}

    with pytest.raises(ValidationError, match="required"):
        await sync_service.start_sync_job(
            scope="all", username="   ", password="p", actor=actor
        )

    fake_mgr = AsyncMock()
    fake_mgr.cancel.return_value = None
    fake_mgr.get.return_value = None
    with patch("app.services.sync_service.job_manager", fake_mgr):
        with pytest.raises(NotFoundError):
            await sync_service.cancel_sync_job(None, actor=actor)
        with pytest.raises(NotFoundError):
            await sync_service.get_sync_job("missing-id")
