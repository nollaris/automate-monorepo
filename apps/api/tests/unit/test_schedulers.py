"""Pure unit characterization tests for async AutoSyncScheduler and LogCleanupScheduler."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.auto_sync_scheduler import AutoSyncScheduler
from app.services.log_cleanup_scheduler import LogCleanupScheduler


async def test_auto_sync_scheduler_skips_when_disabled_or_missing_credentials():
    scheduler = AutoSyncScheduler()

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        new=AsyncMock(return_value=None),
    ):
        assert await scheduler.tick() is False

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        new=AsyncMock(
            return_value={
                "enabled": False,
                "portal_username": "u",
                "portal_password": "p",
            }
        ),
    ):
        assert await scheduler.tick() is False

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        new=AsyncMock(
            return_value={
                "enabled": True,
                "portal_username": "",
                "portal_password": "p",
            }
        ),
    ):
        assert await scheduler.tick() is False


async def test_auto_sync_scheduler_respects_interval_and_enqueues_when_due():
    scheduler = AutoSyncScheduler()
    recent = (datetime.now(UTC) - timedelta(minutes=5)).isoformat()
    due = (datetime.now(UTC) - timedelta(minutes=90)).isoformat()

    with (
        patch(
            "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
            new=AsyncMock(
                return_value={
                    "enabled": True,
                    "scope": "all",
                    "interval_minutes": 60,
                    "portal_username": "u",
                    "portal_password": "p",
                    "last_run_at": recent,
                }
            ),
        ),
        patch(
            "app.services.auto_sync_scheduler.job_manager.start", new=AsyncMock()
        ) as mock_start,
    ):
        assert await scheduler.tick() is False
        mock_start.assert_not_awaited()

    with (
        patch(
            "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
            new=AsyncMock(
                return_value={
                    "enabled": True,
                    "scope": "all",
                    "interval_minutes": 60,
                    "portal_username": "u",
                    "portal_password": "p",
                    "last_run_at": due,
                }
            ),
        ),
        patch(
            "app.services.auto_sync_scheduler.job_manager.start",
            new=AsyncMock(return_value=SimpleNamespace(id="job-123")),
        ) as mock_start,
        patch(
            "app.services.auto_sync_scheduler.db.mark_auto_sync_last_run",
            new=AsyncMock(),
        ) as mock_mark,
        patch(
            "app.services.auto_sync_scheduler.db.record_audit_log",
            new=AsyncMock(),
        ) as mock_audit,
    ):
        assert await scheduler.tick() is True
        mock_start.assert_awaited_once()
        mock_mark.assert_awaited_once()
        mock_audit.assert_awaited_once()


async def test_auto_sync_scheduler_notify_and_lifecycle():
    scheduler = AutoSyncScheduler()
    with patch(
        "app.services.base_scheduler.notify_settings_updated", new=AsyncMock()
    ) as mock_notify:
        await scheduler.notify()
    mock_notify.assert_awaited_once_with("auto_sync")


async def test_log_cleanup_scheduler_skips_when_disabled_or_not_due():
    scheduler = LogCleanupScheduler()

    with patch(
        "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
        new=AsyncMock(return_value=None),
    ):
        assert await scheduler.tick() is False

    recent = datetime.now(UTC) - timedelta(hours=1)
    with patch(
        "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
        new=AsyncMock(
            return_value={
                "auto_clear_enabled": True,
                "clear_interval_hours": 24,
                "last_cleared_at": recent,
            }
        ),
    ):
        assert await scheduler.tick() is False


async def test_log_cleanup_scheduler_runs_cleanup_audits_and_notifies():
    scheduler = LogCleanupScheduler()
    due = datetime.now(UTC) - timedelta(hours=25)
    summary = {"total_deleted": 3, "audit_deleted": 2, "sync_deleted": 1}

    with (
        patch(
            "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
            new=AsyncMock(
                return_value={
                    "auto_clear_enabled": True,
                    "clear_interval_hours": 24,
                    "last_cleared_at": due,
                }
            ),
        ),
        patch(
            "app.services.log_cleanup_scheduler.db.run_log_retention_cleanup",
            new=AsyncMock(return_value=summary),
        ),
        patch(
            "app.services.log_cleanup_scheduler.db.record_audit_log",
            new=AsyncMock(),
        ) as mock_audit,
        patch(
            "app.services.urgent_match_service.purge_expired_passwords_job",
            new=AsyncMock(),
        ) as mock_purge,
    ):
        assert await scheduler.tick() is True
        mock_audit.assert_awaited_once()
        mock_purge.assert_awaited_once()

    with patch(
        "app.services.base_scheduler.notify_settings_updated", new=AsyncMock()
    ) as mock_notify:
        await scheduler.notify()
    mock_notify.assert_awaited_once_with("log_cleanup")


async def test_notify_settings_updated_executes_pg_notify():
    from app.db.engine import notify_settings_updated

    mock_session = MagicMock()
    mock_session.execute = AsyncMock()
    mock_session.commit = AsyncMock()

    class _FakeCtx:
        async def __aenter__(self):
            return mock_session

        async def __aexit__(self, *args):
            return False

    with patch("app.db.engine.get_session_context", return_value=_FakeCtx()):
        await notify_settings_updated("auto_sync")

    mock_session.execute.assert_awaited_once()
    call_args = mock_session.execute.await_args
    assert "pg_notify('settings_updated', :payload)" in str(call_args.args[0])
    assert call_args.args[1] == {"payload": "auto_sync"}
    mock_session.commit.assert_awaited_once()
