import pytest
from fastapi.testclient import TestClient

from app.database import create_user, init_db, record_audit_log
from app.main import app


@pytest.fixture(autouse=True)
def setup_test_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_automate.db")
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


def test_audit_logs_rbac_and_listing(client: TestClient):
    token = get_auth_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    # Record some test logs
    record_audit_log(
        action="TEST_ACTION_1", username="admin", role="admin", details="test details"
    )
    record_audit_log(
        action="TEST_ACTION_2", username="admin", role="admin", details="second details"
    )

    # Admin should access logs
    res = client.get("/api/v1/logs", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert len(data["data"]["logs"]) >= 2
    actions = [item["action"] for item in data["data"]["logs"]]
    assert "TEST_ACTION_1" in actions
    assert "TEST_ACTION_2" in actions

    # Filter by action
    res_filter = client.get("/api/v1/logs?action=TEST_ACTION_1", headers=headers)
    assert res_filter.status_code == 200
    filtered_logs = res_filter.json()["data"]["logs"]
    assert all(item["action"] == "TEST_ACTION_1" for item in filtered_logs)

    # Unauthenticated should be 401 using a fresh client without cookies
    fresh_client = TestClient(app)
    res_unauth = fresh_client.get("/api/v1/logs")
    assert res_unauth.status_code == 401
