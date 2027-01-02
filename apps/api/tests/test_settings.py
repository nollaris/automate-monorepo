import pytest
from fastapi.testclient import TestClient

from app.database import create_user, init_db, save_or_update_record
from app.main import app


@pytest.fixture(autouse=True)
def setup_test_db():
    init_db()
    create_user(
        username="testadmin",
        password="TestAdmin123!",
        full_name="Test Admin",
        role="admin",
    )


@pytest.fixture
def client():
    return TestClient(app)


def get_auth_token(
    client: TestClient, username: str = "testadmin", password: str = "TestAdmin123!"
):
    res = client.post(
        "/api/v1/auth/login", json={"username": username, "password": password}
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


def test_settings_db_stats_and_clear(client: TestClient):
    token = get_auth_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    # Add dummy record
    save_or_update_record({"Ref No": "TEST-01", "ประเภทการขอ": "ขอเปิดสิทธิ์ใหม่"})

    # Check stats
    res_stats = client.get("/api/v1/settings/database/stats", headers=headers)
    assert res_stats.status_code == 200
    stats = res_stats.json()["data"]
    assert stats["requests_count"] >= 1

    # Clear requests via settings
    res_clear = client.post("/api/v1/settings/database/clear-requests", headers=headers)
    assert res_clear.status_code == 200

    # Verify requests count is now 0
    res_stats2 = client.get("/api/v1/settings/database/stats", headers=headers)
    assert res_stats2.json()["data"]["requests_count"] == 0


def test_auto_sync_settings_crud_and_scheduler_tick(client: TestClient):
    from unittest.mock import MagicMock, patch

    from app.services.auto_sync_scheduler import AutoSyncScheduler

    token = get_auth_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    # Initial defaults
    res_get = client.get("/api/v1/settings/auto-sync", headers=headers)
    assert res_get.status_code == 200
    initial = res_get.json()["data"]
    assert initial["enabled"] is False
    assert initial["scope"] == "all"
    assert initial["interval_minutes"] == 60
    assert initial["has_password"] is False

    # Cannot enable without credentials
    res_bad = client.put(
        "/api/v1/settings/auto-sync",
        headers=headers,
        json={
            "enabled": True,
            "scope": "paolo",
            "interval_minutes": 30,
            "portal_username": "",
            "portal_password": "",
        },
    )
    assert res_bad.status_code == 400

    # Save encrypted credentials & schedule
    res_put = client.put(
        "/api/v1/settings/auto-sync",
        headers=headers,
        json={
            "enabled": True,
            "scope": "paolo",
            "interval_minutes": 15,
            "portal_username": "portal_admin",
            "portal_password": "PortalSecretPassword!",
        },
    )
    assert res_put.status_code == 200
    saved = res_put.json()["data"]
    assert saved["enabled"] is True
    assert saved["scope"] == "paolo"
    assert saved["interval_minutes"] == 15
    assert saved["portal_username"] == "portal_admin"
    assert saved["has_password"] is True
    assert "PortalSecretPassword!" not in res_put.text

    # Update interval without re-entering password preserves existing encrypted password
    res_put2 = client.put(
        "/api/v1/settings/auto-sync",
        headers=headers,
        json={
            "enabled": True,
            "scope": "phyathai",
            "interval_minutes": 45,
            "portal_username": "portal_admin",
            "portal_password": "",
        },
    )
    assert res_put2.status_code == 200
    assert res_put2.json()["data"]["has_password"] is True
    assert res_put2.json()["data"]["interval_minutes"] == 45

    # Scheduler tick starts auto job using decrypted password and respects interval
    scheduler = AutoSyncScheduler()
    fake_job = MagicMock(id="auto-job-1")
    with patch(
        "app.services.auto_sync_scheduler.job_manager.start", return_value=fake_job
    ) as mock_start:
        started = scheduler.tick()
        assert started is True
        mock_start.assert_called_once_with(
            scope="phyathai",
            username="portal_admin",
            password="PortalSecretPassword!",
            source="auto",
            triggered_by="auto-sync",
        )
        # Immediate second tick should be skipped because interval has not elapsed
        assert scheduler.tick() is False

    # Manual trigger endpoint uses saved credentials
    with patch(
        "app.services.settings_service.job_manager.start", return_value=fake_job
    ) as mock_trigger:
        fake_job.to_dict.return_value = {"id": "auto-job-1", "status": "running"}
        res_trigger = client.post("/api/v1/settings/auto-sync/trigger", headers=headers)
        assert res_trigger.status_code == 202
        assert res_trigger.json()["data"]["id"] == "auto-job-1"
        mock_trigger.assert_called_once()


async def test_log_retention_settings_limits_cleanup_and_scheduler(client: TestClient):
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import text

    from app.database import create_session, get_session_context, record_audit_log
    from app.services.log_cleanup_scheduler import LogCleanupScheduler

    token = get_auth_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Default retention settings & limits
    res_get = client.get("/api/v1/settings/log-retention", headers=headers)
    assert res_get.status_code == 200
    initial = res_get.json()["data"]
    assert initial["auto_clear_enabled"] is True
    assert initial["clear_interval_hours"] == 24
    assert initial["audit_retention_days"] == 90
    assert initial["audit_max_records"] == 50000
    assert initial["sync_retention_days"] == 30
    assert initial["sync_max_records"] == 1000
    assert initial["session_retention_days"] == 7
    assert initial["limits"]["audit_retention_days"]["max"] == 365
    assert initial["limits"]["audit_max_records"]["max"] == 500000

    # 2. Enforce max limits (exceeding max should fail validation 422)
    res_over_limit = client.put(
        "/api/v1/settings/log-retention",
        headers=headers,
        json={
            "auto_clear_enabled": True,
            "clear_interval_hours": 24,
            "audit_retention_days": 999,
            "audit_max_records": 50000,
            "sync_retention_days": 30,
            "sync_max_records": 1000,
            "session_retention_days": 7,
        },
    )
    assert res_over_limit.status_code == 422

    # 3. Update retention policy with valid values
    res_put = client.put(
        "/api/v1/settings/log-retention",
        headers=headers,
        json={
            "auto_clear_enabled": True,
            "clear_interval_hours": 12,
            "audit_retention_days": 30,
            "audit_max_records": 100,
            "sync_retention_days": 14,
            "sync_max_records": 50,
            "session_retention_days": 7,
        },
    )
    assert res_put.status_code == 200
    updated = res_put.json()["data"]
    assert updated["clear_interval_hours"] == 12
    assert updated["audit_retention_days"] == 30
    assert updated["audit_max_records"] == 100

    # 4. Seed old audit logs (>30d), excess audit logs (>100), and old expired session
    for i in range(105):
        await record_audit_log(
            action="TEST_LOG", username="testadmin", details={"idx": i}
        )

    async with get_session_context() as session:
        uid = (
            await session.execute(
                text("SELECT id FROM public.system_users WHERE username = 'testadmin'")
            )
        ).scalar_one()

    old_exp = (datetime.now(UTC) - timedelta(days=15)).strftime("%Y-%m-%d %H:%M:%S")
    await create_session(
        session_id="11111111-1111-1111-1111-111111111111",
        user_id=uid,
        device_info="old-test-device",
        expires_at=old_exp,
    )
    async with get_session_context() as session:
        await session.execute(
            text(
                """
                UPDATE public.user_sessions
                SET status = 'revoked',
                    revoked_at = NOW() - INTERVAL '15 days',
                    expires_at = NOW() - INTERVAL '15 days'
                WHERE id = '11111111-1111-1111-1111-111111111111'::uuid
                """
            )
        )
        await session.commit()

    # 5. Manual cleanup run prunes excess audit logs and old revoked session
    res_run = client.post("/api/v1/settings/log-retention/run", headers=headers)
    assert res_run.status_code == 200
    summary = res_run.json()["data"]
    assert summary["audit_deleted"] >= 5
    assert summary["sessions_deleted"] >= 1

    async with get_session_context() as session:
        cnt = (
            await session.execute(text("SELECT COUNT(*) FROM public.audit_logs"))
        ).scalar_one()
        assert cnt <= 101
        sess = (
            await session.execute(
                text(
                    "SELECT 1 FROM public.user_sessions WHERE id = '11111111-1111-1111-1111-111111111111'::uuid"
                )
            )
        ).first()
        assert sess is None

    # 6. Scheduler tick respects clear_interval_hours (should skip immediately after run)
    scheduler = LogCleanupScheduler()
    assert await scheduler.tick() is False
