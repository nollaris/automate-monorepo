"""Pure unit characterization tests for AutoSyncScheduler and LogCleanupScheduler."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.services.auto_sync_scheduler import AutoSyncScheduler
from app.services.log_cleanup_scheduler import LogCleanupScheduler


def test_auto_sync_scheduler_skips_when_disabled_or_missing_credentials():
    scheduler = AutoSyncScheduler()

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        return_value=None,
    ):
        assert scheduler.tick() is False

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        return_value={"enabled": False, "portal_username": "u", "portal_password": "p"},
    ):
        assert scheduler.tick() is False

    with patch(
        "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
        return_value={"enabled": True, "portal_username": "", "portal_password": "p"},
    ):
        assert scheduler.tick() is False


def test_auto_sync_scheduler_respects_interval_and_enqueues_when_due():
    scheduler = AutoSyncScheduler()
    recent = (datetime.now(UTC) - timedelta(minutes=5)).isoformat()
    due = (datetime.now(UTC) - timedelta(minutes=90)).isoformat()

    with (
        patch(
            "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
            return_value={
                "enabled": True,
                "scope": "all",
                "interval_minutes": 60,
                "portal_username": "u",
                "portal_password": "p",
                "last_run_at": recent,
            },
        ),
        patch("app.services.auto_sync_scheduler.job_manager.start") as mock_start,
    ):
        assert scheduler.tick() is False
        mock_start.assert_not_called()

    with (
        patch(
            "app.services.auto_sync_scheduler.db.get_auto_sync_credentials",
            return_value={
                "enabled": True,
                "scope": "all",
                "interval_minutes": 60,
                "portal_username": "u",
                "portal_password": "p",
                "last_run_at": due,
            },
        ),
        patch(
            "app.services.auto_sync_scheduler.job_manager.start",
            return_value=SimpleNamespace(id="job-123"),
        ) as mock_start,
        patch(
            "app.services.auto_sync_scheduler.db.mark_auto_sync_last_run"
        ) as mock_mark,
        patch("app.services.auto_sync_scheduler.db.record_audit_log") as mock_audit,
    ):
        assert scheduler.tick() is True
        mock_start.assert_called_once()
        mock_mark.assert_called_once()
        mock_audit.assert_called_once()


def test_auto_sync_scheduler_notify_and_lifecycle():
    scheduler = AutoSyncScheduler()
    with patch("app.services.base_scheduler.notify_settings_updated") as mock_notify:
        scheduler.notify()
    mock_notify.assert_called_once_with("auto_sync")

    scheduler.wake_local()
    assert scheduler._wake_event.is_set()


def test_log_cleanup_scheduler_skips_when_disabled_or_not_due():
    scheduler = LogCleanupScheduler()

    with patch(
        "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
        return_value=None,
    ):
        assert scheduler.tick() is False

    recent = datetime.now(UTC) - timedelta(hours=1)
    with patch(
        "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
        return_value={
            "auto_clear_enabled": True,
            "clear_interval_hours": 24,
            "last_cleared_at": recent,
        },
    ):
        assert scheduler.tick() is False


def test_log_cleanup_scheduler_runs_cleanup_audits_and_notifies():
    scheduler = LogCleanupScheduler()
    due = datetime.now(UTC) - timedelta(hours=25)
    summary = {"total_deleted": 3, "audit_deleted": 2, "sync_deleted": 1}

    with (
        patch(
            "app.services.log_cleanup_scheduler.db.get_log_retention_settings",
            return_value={
                "auto_clear_enabled": True,
                "clear_interval_hours": 24,
                "last_cleared_at": due,
            },
        ),
        patch(
            "app.services.log_cleanup_scheduler.db.run_log_retention_cleanup",
            return_value=summary,
        ),
        patch("app.services.log_cleanup_scheduler.db.record_audit_log") as mock_audit,
        patch(
            "app.services.urgent_match_service.purge_expired_passwords_job"
        ) as mock_purge,
    ):
        assert scheduler.tick() is True
        mock_audit.assert_called_once()
        mock_purge.assert_called_once()

    with patch("app.services.base_scheduler.notify_settings_updated") as mock_notify:
        scheduler.notify()
    mock_notify.assert_called_once_with("log_cleanup")


def test_notify_settings_updated_executes_pg_notify():
    from app.db.connection import notify_settings_updated

    mock_conn = MagicMock()
    with patch("app.db.connection.get_db_connection", return_value=mock_conn):
        notify_settings_updated("auto_sync")
    mock_conn.execute.assert_called_once_with(
        "SELECT pg_notify('settings_updated', %s)", ("auto_sync",)
    )
    mock_conn.commit.assert_called_once()
    mock_conn.close.assert_called_once()
