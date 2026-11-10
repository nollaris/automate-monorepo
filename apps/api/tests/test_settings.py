import pytest
from fastapi.testclient import TestClient

from app.database import create_user, init_db, save_or_update_record
from app.main import app


@pytest.fixture(autouse=True)
def setup_test_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_settings.db")
    monkeypatch.setattr("app.database.DB_PATH", test_db)
    monkeypatch.setattr("app.config.DB_PATH", test_db)
    init_db(test_db)
    create_user(
        username="testadmin",
        password="TestAdmin123!",
        full_name="Test Admin",
        role="admin",
        db_path=test_db,
    )
    return test_db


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
