import pytest
from fastapi.testclient import TestClient

from app.database import create_user, init_db, record_audit_log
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
    assert all("ip_address" not in item for item in data["data"]["logs"])

    # Filter by action
    res_filter = client.get("/api/v1/logs?action=TEST_ACTION_1", headers=headers)
    assert res_filter.status_code == 200
    filtered_logs = res_filter.json()["data"]["logs"]
    assert all(item["action"] == "TEST_ACTION_1" for item in filtered_logs)

    # Unauthenticated should be 401 using a fresh client without cookies
    fresh_client = TestClient(app)
    res_unauth = fresh_client.get("/api/v1/logs")
    assert res_unauth.status_code == 401


def test_get_audit_log_by_id(client: TestClient):
    token = get_auth_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    record_audit_log(
        action="TEST_DETAIL_ACTION",
        username="admin",
        role="admin",
        target_type="user",
        target_id="42",
        details={"key": "value"},
    )

    list_res = client.get("/api/v1/logs?action=TEST_DETAIL_ACTION", headers=headers)
    assert list_res.status_code == 200
    logs = list_res.json()["data"]["logs"]
    assert len(logs) >= 1
    log_id = logs[0]["id"]

    detail_res = client.get(f"/api/v1/logs/{log_id}", headers=headers)
    assert detail_res.status_code == 200
    detail_data = detail_res.json()
    assert detail_data["success"] is True
    assert detail_data["data"]["id"] == log_id
    assert detail_data["data"]["action"] == "TEST_DETAIL_ACTION"
    assert detail_data["data"]["target_type"] == "user"
    assert detail_data["data"]["target_id"] == "42"
    assert "ip_address" not in detail_data["data"]

    not_found_res = client.get("/api/v1/logs/999999999", headers=headers)
    assert not_found_res.status_code == 404

    fresh_client = TestClient(app)
    unauth_res = fresh_client.get(f"/api/v1/logs/{log_id}")
    assert unauth_res.status_code == 401
