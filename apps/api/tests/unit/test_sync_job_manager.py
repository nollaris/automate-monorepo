"""Direct unit tests for SyncJobManager lifecycle, cancellation, and persistence logging."""

import logging
import threading
import time
from unittest.mock import patch

from app.services.automate_sync_service import AutomateSyncService
from app.services.sync_jobs import SyncJobManager, SyncJobStatus


def _wait_for(predicate, timeout: float = 3.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if predicate():
            return
        time.sleep(0.02)
    raise AssertionError("Timed out waiting for condition")


def test_cancel_clears_active_state_and_does_not_clobber_next_job():
    mgr = SyncJobManager()
    gate = threading.Event()

    def slow_worker(self, q):
        q.put({"step": "auth", "progress": 10, "message": "working"})
        gate.wait(2.0)
        q.put(None)

    with (
        patch.object(AutomateSyncService, "_run_sync_worker", slow_worker),
        patch("app.services.sync_jobs.db.record_sync_history"),
        patch("app.services.sync_jobs.db.record_audit_log"),
    ):
        job1 = mgr.start(
            scope="paolo", username="u", password="p", triggered_by="admin"
        )
        cancelled = mgr.cancel(job1.id)
        assert cancelled is not None
        assert cancelled.status == SyncJobStatus.CANCELLED
        assert mgr._active_id is None
        assert mgr._active_service is None

        # Start a second job immediately while job1's worker thread hasn't exited yet
        job2 = mgr.start(
            scope="paolo", username="u", password="p", triggered_by="admin"
        )
        assert mgr._active_id == job2.id

        gate.set()
        _wait_for(lambda: mgr.get(job2.id).status != SyncJobStatus.RUNNING)
        assert mgr._active_id is None
        assert mgr._active_service is None
        assert "password" not in job2.to_dict()


def test_persistence_failures_are_logged_not_silenced(caplog):
    mgr = SyncJobManager()

    def ok_worker(self, q):
        q.put(
            {
                "step": "completed",
                "progress": 100,
                "message": "done",
                "data": {"saved_count": 2},
            }
        )
        q.put(None)

    with (
        caplog.at_level(logging.ERROR, logger="app.services.sync_jobs"),
        patch.object(AutomateSyncService, "_run_sync_worker", ok_worker),
        patch(
            "app.services.sync_jobs.db.record_sync_history",
            side_effect=RuntimeError("db down"),
        ),
        patch(
            "app.services.sync_jobs.db.record_audit_log",
            side_effect=RuntimeError("audit down"),
        ),
    ):
        job = mgr.start(scope="paolo", username="u", password="p", triggered_by="admin")
        _wait_for(
            lambda: (
                mgr.get(job.id).status == SyncJobStatus.COMPLETED
                and "Failed to record audit log for sync job" in caplog.text
            )
        )

    assert "Failed to persist sync_history" in caplog.text


def test_sync_service_validation_and_not_found():
    from unittest.mock import MagicMock

    import pytest

    from app.core.exceptions import NotFoundError, ValidationError
    from app.services import sync_service

    actor = {"id": 1, "username": "admin", "role": "admin"}

    with pytest.raises(ValidationError, match="Unknown hospital scope"):
        sync_service.start_sync_job(
            scope="invalid", username="u", password="p", actor=actor
        )

    with pytest.raises(ValidationError, match="required"):
        sync_service.start_sync_job(
            scope="paolo", username="   ", password="p", actor=actor
        )

    fake_mgr = MagicMock()
    fake_mgr.cancel.return_value = None
    fake_mgr.get.return_value = None
    with patch("app.services.sync_service.job_manager", fake_mgr):
        with pytest.raises(NotFoundError):
            sync_service.cancel_sync_job(None, actor=actor)
        with pytest.raises(NotFoundError):
            sync_service.get_sync_job("missing-id")
