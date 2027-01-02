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
    monkeypatch.delenv("DATABASE_NAME", raising=False)
    monkeypatch.delenv("DATABASE_PORT", raising=False)
    s = Settings(
        _env_file=None,
        SECRET_KEY="test-secret",
        DATABASE_USER="automate",
        DATABASE_PASSWORD="P@ssw0rd#1",
        DATABASE_HOST="db",
    )
    assert s.DATABASE_URL == "postgresql://automate:P%40ssw0rd%231@db:5432/automate"

    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        Settings(_env_file=None, SECRET_KEY="", DATABASE_PASSWORD="pw")

    with pytest.raises(RuntimeError, match="DATABASE_PASSWORD"):
        Settings(
            _env_file=None,
            SECRET_KEY="sec",
            DATABASE_PASSWORD="",
            DATABASE_URL=None,
        )


async def test_seed_initial_admin_generates_random_password_when_empty(capsys):
    from sqlalchemy import text

    async with db.get_session_context() as session:
        await session.execute(text("DELETE FROM public.refresh_tokens"))
        await session.execute(text("DELETE FROM public.user_sessions"))
        await session.execute(text("DELETE FROM public.system_users"))
        await session.commit()

    await db.seed_initial_admin(admin_username="freshadmin", admin_password="")

    captured = capsys.readouterr()
    assert "Username : freshadmin" in captured.out
    password_line = next(
        line for line in captured.out.splitlines() if "Password : " in line
    )
    generated_pw = password_line.split("Password : ", 1)[1].strip()
    assert len(generated_pw) >= 12

    user = await db.authenticate_user("freshadmin", generated_pw)
    assert user is not None
    assert user["must_change_password"] is True


def test_single_secret_key_no_citizen_id_pepper(monkeypatch):
    s = Settings(
        _env_file=None,
        SECRET_KEY="only-secret-key",
        DATABASE_PASSWORD="pw",
    )
    assert not hasattr(s, "CITIZEN_ID_PEPPER")

    baseline_hash, baseline_last4 = db.compute_citizen_id_hmac("1100501234567")
    assert baseline_hash is not None
    assert baseline_last4 == "4567"

    monkeypatch.setenv("CITIZEN_ID_PEPPER", "should-be-ignored")
    after_hash, after_last4 = db.compute_citizen_id_hmac("1100501234567")
    assert after_hash == baseline_hash
    assert after_last4 == baseline_last4


async def test_citizen_id_encrypted_at_rest_and_decrypted_on_read():
    from sqlalchemy import text

    raw_cid = "1100501234567"
    encrypted = db.encrypt_citizen_id(raw_cid)
    assert encrypted is not None
    assert encrypted != raw_cid
    assert raw_cid not in encrypted
    assert encrypted.startswith("gAAAAA")
    assert db.decrypt_citizen_id(encrypted) == raw_cid
    assert db.decrypt_citizen_id("not-a-valid-fernet-token") is None

    await db.save_or_update_record(
        {
            "Ref No": "ENC-TEST-001",
            "ประเภทการขอ": "ขอ Username",
            "ชื่อผู้ขอ (ภาษาไทย)": "ทดสอบ เข้ารหัส",
            "เลขที่บัตรประชาชน": raw_cid,
            "โรงพยาบาล": "โรงพยาบาลพญาไท 1",
        }
    )

    async with db.get_session_context() as session:
        row = (
            (
                await session.execute(
                    text(
                        "SELECT citizen_id, citizen_id_last4 FROM public.user_requests WHERE ref_no = :ref_no"
                    ),
                    {"ref_no": "ENC-TEST-001"},
                )
            )
            .mappings()
            .first()
        )

    assert row is not None
    assert row["citizen_id"] is not None
    assert row["citizen_id"] != raw_cid
    assert raw_cid not in row["citizen_id"]
    assert row["citizen_id"].startswith("gAAAAA")
    assert row["citizen_id_last4"] == "4567"

    hydrated = await db.get_record_by_ref_no("ENC-TEST-001")
    assert hydrated is not None
    assert hydrated["เลขที่บัตรประชาชน"] == raw_cid


async def test_init_db_encrypts_legacy_plaintext_citizen_id():
    from sqlalchemy import text

    raw_cid = "1234567890123"
    async with db.get_session_context() as session:
        await session.execute(
            text(
                """
                INSERT INTO public.user_requests (ref_no, req_type, citizen_id)
                VALUES (:ref_no, :req_type, :citizen_id)
                """
            ),
            {
                "ref_no": "LEGACY-PLAIN-001",
                "req_type": "ขอ Username",
                "citizen_id": raw_cid,
            },
        )
        await session.commit()

    await db.init_db()

    async with db.get_session_context() as session:
        row = (
            (
                await session.execute(
                    text(
                        "SELECT citizen_id, citizen_id_hash, citizen_id_last4 FROM public.user_requests WHERE ref_no = :ref_no"
                    ),
                    {"ref_no": "LEGACY-PLAIN-001"},
                )
            )
            .mappings()
            .first()
        )

    assert row is not None
    assert row["citizen_id"].startswith("gAAAAA")
    assert row["citizen_id"] != raw_cid
    assert row["citizen_id_hash"] is not None
    assert row["citizen_id_last4"] == "0123"

    hydrated = db.get_record_by_ref_no("LEGACY-PLAIN-001")
    assert hydrated is not None
    assert hydrated["เลขที่บัตรประชาชน"] == raw_cid


def test_settings_reads_cookie_secure_and_cors_origins():
    from app.main import _resolve_cors_origins

    s = Settings(
        _env_file=None,
        SECRET_KEY="test-secret",
        DATABASE_PASSWORD="pw",
        COOKIE_SECURE=True,
        CORS_ORIGINS="https://app.example.com/, https://admin.example.com",
        NEXT_PUBLIC_URL="https://app.example.com",
    )
    assert s.COOKIE_SECURE is True
    assert _resolve_cors_origins(s) == [
        "https://app.example.com",
        "https://admin.example.com",
    ]


def test_login_sets_secure_cookie_when_enabled():
    from app.main import create_app

    secure_app = create_app(
        Settings(
            _env_file=None,
            SECRET_KEY="test-secret",
            DATABASE_PASSWORD="pw",
            COOKIE_SECURE=True,
        )
    )
    secure_client = TestClient(secure_app)
    res = secure_client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert res.status_code == 200
    set_cookies = res.headers.get_list("set-cookie")
    assert len(set_cookies) == 2
    assert all(
        "; Secure" in header or "; secure" in header.lower() for header in set_cookies
    )
