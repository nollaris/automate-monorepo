import pytest
from fastapi.testclient import TestClient

from app.core import rate_limit
from app.database import create_user, init_db
from app.main import app


@pytest.fixture(autouse=True)
def setup_db():
    init_db()
    create_user(
        username="ratelimitadmin",
        password="TestAdmin123!",
        full_name="RL Admin",
        role="admin",
    )
    rate_limit.reset_rate_limits()
    yield
    rate_limit.reset_rate_limits()


def _headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "ratelimitadmin", "password": "TestAdmin123!"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


@pytest.mark.parametrize("path", ["/api/v1/logs", "/api/v1/requests"])
def test_data_table_endpoints_are_rate_limited(monkeypatch, path):
    client = TestClient(app)
    headers = _headers(client)
    monkeypatch.setattr(rate_limit, "DATA_TABLE_LIMIT", 3)
    monkeypatch.setattr(rate_limit, "DATA_TABLE_WINDOW_SECONDS", 60.0)

    for _ in range(3):
        assert client.get(path, headers=headers).status_code == 200

    res = client.get(path, headers=headers)
    assert res.status_code == 429
    assert int(res.headers["Retry-After"]) >= 1
    assert res.json()["success"] is False


def test_login_endpoint_is_rate_limited(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(rate_limit, "AUTH_LOGIN_LIMIT", 2)
    monkeypatch.setattr(rate_limit, "AUTH_LOGIN_WINDOW_SECONDS", 60.0)

    for _ in range(2):
        res = client.post(
            "/api/v1/auth/login",
            json={"username": "ratelimitadmin", "password": "wrong-password"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/v1/auth/login",
        json={"username": "ratelimitadmin", "password": "wrong-password"},
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1


def test_refresh_endpoint_is_rate_limited(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(rate_limit, "AUTH_REFRESH_LIMIT", 2)
    monkeypatch.setattr(rate_limit, "AUTH_REFRESH_WINDOW_SECONDS", 60.0)

    for _ in range(2):
        res = client.post("/api/v1/auth/refresh", json={})
        assert res.status_code == 401

    blocked = client.post("/api/v1/auth/refresh", json={})
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1


def test_upload_endpoint_is_rate_limited(monkeypatch):
    client = TestClient(app)
    headers = _headers(client)
    monkeypatch.setattr(rate_limit, "UPLOAD_LIMIT", 2)
    monkeypatch.setattr(rate_limit, "UPLOAD_WINDOW_SECONDS", 60.0)

    for _ in range(2):
        res = client.post(
            "/api/v1/uploads",
            files=[("pdf_files", ("bad.txt", b"hello", "text/plain"))],
            headers=headers,
        )
        assert res.status_code == 400

    blocked = client.post(
        "/api/v1/uploads",
        files=[("pdf_files", ("bad.txt", b"hello", "text/plain"))],
        headers=headers,
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
