"""Tests for central domain exceptions and FastAPI error envelope handlers."""

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.core.error_handlers import register_exception_handlers
from app.core.exceptions import (
    AuthenticationError,
    AuthorizationError,
    ConflictError,
    DatabaseOperationError,
    ExternalServiceError,
    NotFoundError,
    ValidationError,
)


def _build_test_client() -> TestClient:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/validation")
    def _validation():
        raise ValidationError("Invalid payload field")

    @app.get("/auth")
    def _auth():
        raise AuthenticationError("Bad credentials")

    @app.get("/authz")
    def _authz():
        raise AuthorizationError()

    @app.get("/not-found")
    def _not_found():
        raise NotFoundError("Missing item")

    @app.get("/conflict")
    def _conflict():
        raise ConflictError("Already running")

    @app.get("/external")
    def _external():
        raise ExternalServiceError("Upstream timeout")

    @app.get("/db-error")
    def _db_error():
        raise psycopg.OperationalError("secret-dsn-or-sql-details")

    @app.get("/db-op-error")
    def _db_op_error():
        raise DatabaseOperationError()

    @app.get("/unexpected")
    def _unexpected():
        raise RuntimeError("sensitive internal trace")

    @app.get("/http-exc")
    def _http_exc():
        raise HTTPException(status_code=404, detail="Not here")

    return TestClient(app, raise_server_exceptions=False)


def test_domain_exceptions_map_to_standard_envelope(monkeypatch):
    client = _build_test_client()

    cases = [
        ("/validation", 400, "BAD_REQUEST", "Invalid payload field"),
        ("/auth", 401, "UNAUTHORIZED", "Bad credentials"),
        (
            "/authz",
            403,
            "FORBIDDEN",
            "คุณไม่มีสิทธิ์ทำรายการนี้",
        ),
        ("/not-found", 404, "NOT_FOUND", "Missing item"),
        ("/conflict", 409, "CONFLICT", "Already running"),
        ("/external", 502, "EXTERNAL_SERVICE_ERROR", "Upstream timeout"),
        (
            "/db-op-error",
            500,
            "INTERNAL_SERVER_ERROR",
            "ไม่สามารถอ่านหรือบันทึกฐานข้อมูลได้",
        ),
        ("/http-exc", 404, "NOT_FOUND", "Not here"),
    ]
    for path, status_code, error_code, message in cases:
        resp = client.get(path)
        assert resp.status_code == status_code
        body = resp.json()
        assert body["success"] is False
        assert body["error"]["code"] == error_code
        assert body["error"]["message"] == message


def test_internal_database_and_unexpected_errors_do_not_leak_details():
    client = _build_test_client()

    db_resp = client.get("/db-error")
    assert db_resp.status_code == 500
    assert db_resp.json()["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert db_resp.json()["error"]["message"] == "ไม่สามารถอ่านหรือบันทึกฐานข้อมูลได้"
    assert "secret-dsn" not in db_resp.text

    unexp_resp = client.get("/unexpected")
    assert unexp_resp.status_code == 500
    assert unexp_resp.json()["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert (
        unexp_resp.json()["error"]["message"]
        == "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง"
    )
    assert "sensitive internal trace" not in unexp_resp.text
