import pytest
from fastapi.testclient import TestClient

from app import database as db
from app.config import Settings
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


def test_settings_encodes_postgres_password_and_fails_fast(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    s = Settings(
        _env_file=None,
        SECRET_KEY="test-secret",
        POSTGRES_USER="automate",
        POSTGRES_PASSWORD="P@ssw0rd#1",
        POSTGRES_HOST="db",
    )
    assert s.DATABASE_URL == "postgresql://automate:P%40ssw0rd%231@db:5432/automate"
    assert s.PAOLO_MIN_DELAY == 2.0
    assert s.AUTO_MIGRATE_SQLITE is True

    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        Settings(_env_file=None, SECRET_KEY="", POSTGRES_PASSWORD="pw")

    with pytest.raises(RuntimeError, match="POSTGRES_PASSWORD"):
        Settings(
            _env_file=None,
            SECRET_KEY="sec",
            POSTGRES_PASSWORD="",
            DATABASE_URL=None,
        )


def test_seed_initial_admin_requires_password_when_no_admin_exists():
    conn = db.get_db_connection()
    cur = conn.cursor()
    cur.execute("DELETE FROM refresh_tokens")
    cur.execute("DELETE FROM user_sessions")
    cur.execute("DELETE FROM system_users")
    conn.commit()
    conn.close()

    with pytest.raises(RuntimeError, match="ADMIN_PASSWORD"):
        db.seed_initial_admin(admin_username="freshadmin", admin_password="")
