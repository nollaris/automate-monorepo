from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "api"}


def test_api_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"
    assert "status" not in body  # Ensure no duplicate top-level status


def test_api_v1_health():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"
    assert "status" not in body


def test_openapi_schema():
    response = client.get("/openapi.json")
    assert response.status_code == 200
    data = response.json()
    assert data["info"]["title"] == "Automate System REST API"
    assert "/api/v1/auth/login" in data["paths"]


def test_unauthenticated_access_denied():
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    body = response.json()
    assert body["success"] is False
    assert "error" in body
    assert body["error"]["code"] == "UNAUTHORIZED"
    assert "detail" not in body  # Verified: No duplicate top-level 'detail'


def test_invalid_login():
    response = client.post(
        "/api/v1/auth/login",
        json={"username": "nonexistent_user", "password": "wrongpassword123"},
    )
    assert response.status_code == 401
    body = response.json()
    assert body["success"] is False
    assert "error" in body
    assert body["error"]["code"] == "UNAUTHORIZED"
    assert "detail" not in body  # Verified: No duplicate top-level 'detail'
