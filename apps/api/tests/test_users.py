import os

from fastapi.testclient import TestClient

from app.main import app


def _login(client: TestClient, username: str, password: str) -> None:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200, res.text


def _get_user_id(client: TestClient, username: str) -> int:
    res = client.get("/api/v1/users")
    assert res.status_code == 200, res.text
    users = res.json()["data"]
    user = next((u for u in users if u["username"] == username), None)
    assert user is not None, f"Seeded user {username!r} not found"
    return user["id"]


def test_admin_reset_user_password_success():
    admin_client = TestClient(app)
    _login(admin_client, "admin", os.environ["ADMIN_PASSWORD"])
    operator_id = _get_user_id(admin_client, "operator")

    res = admin_client.post(
        f"/api/v1/users/{operator_id}/reset-password",
        json={"new_password": "NewTemp@Password1", "must_change_password": True},
    )
    assert res.status_code == 200, res.text
    assert res.json()["data"]["message"] == "Password reset successfully"

    operator_client = TestClient(app)
    login_res = operator_client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "NewTemp@Password1"},
    )
    assert login_res.status_code == 200, login_res.text
    assert login_res.json()["data"]["user"]["must_change_password"] is True


def test_admin_reset_user_password_too_short_returns_400():
    admin_client = TestClient(app)
    _login(admin_client, "admin", os.environ["ADMIN_PASSWORD"])
    operator_id = _get_user_id(admin_client, "operator")

    res = admin_client.post(
        f"/api/v1/users/{operator_id}/reset-password",
        json={"new_password": "short", "must_change_password": False},
    )
    assert res.status_code == 400, res.text


def test_admin_reset_nonexistent_user_returns_404():
    admin_client = TestClient(app)
    _login(admin_client, "admin", os.environ["ADMIN_PASSWORD"])

    res = admin_client.post(
        "/api/v1/users/999999/reset-password",
        json={"new_password": "NewTemp@Password1", "must_change_password": True},
    )
    assert res.status_code == 404, res.text


def test_non_admin_cannot_reset_password():
    operator_client = TestClient(app)
    _login(operator_client, "operator", "Operator@Automate2026")

    res = operator_client.post(
        "/api/v1/users/1/reset-password",
        json={"new_password": "NewTemp@Password1", "must_change_password": True},
    )
    assert res.status_code == 403, res.text
