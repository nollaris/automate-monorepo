"""Phase 0 characterization tests for core API contracts and error envelopes."""

import os

from fastapi.testclient import TestClient

from app import database as db
from app.main import app


def _login(client: TestClient, username: str, password: str) -> None:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200, res.text


def test_duplicate_and_missing_user_envelopes():
    client = TestClient(app)
    _login(client, "admin", os.environ["ADMIN_PASSWORD"])

    dup = client.post(
        "/api/v1/users",
        json={
            "username": "operator",
            "password": "Password123!",
            "full_name": "Dup",
            "role": "operator",
        },
    )
    assert dup.status_code == 400
    assert dup.json()["success"] is False
    assert dup.json()["error"]["code"] == "BAD_REQUEST"

    missing_del = client.delete("/api/v1/users/999999")
    assert missing_del.status_code == 404
    assert missing_del.json()["success"] is False
    assert missing_del.json()["error"]["code"] == "NOT_FOUND"


def test_operator_request_access_and_status_transitions():
    db.create_user(
        username="op_char_pt1",
        password="Password123!",
        full_name="Op PT1",
        role="operator",
        hospital_codes=["PT1"],
    )
    db.save_or_update_record(
        {
            "Ref No": "CHAR-PT1-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Alice Char",
            "โรงพยาบาล": "โรงพยาบาลพญาไท 1",
        }
    )
    db.save_or_update_record(
        {
            "Ref No": "CHAR-PT2-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Bob Char",
            "โรงพยาบาล": "โรงพยาบาลพญาไท 2",
        }
    )

    op_client = TestClient(app)
    _login(op_client, "op_char_pt1", "Password123!")

    # Assigned request -> 200
    ok_res = op_client.get("/api/v1/requests/CHAR-PT1-001")
    assert ok_res.status_code == 200
    assert ok_res.json()["success"] is True

    # Unassigned request -> 403 FORBIDDEN
    forbidden_res = op_client.get("/api/v1/requests/CHAR-PT2-001")
    assert forbidden_res.status_code == 403
    assert forbidden_res.json()["error"]["code"] == "FORBIDDEN"

    # Missing request -> 404 NOT_FOUND
    not_found_res = op_client.get("/api/v1/requests/DOES-NOT-EXIST")
    assert not_found_res.status_code == 404
    assert not_found_res.json()["error"]["code"] == "NOT_FOUND"

    # Status transition: pending -> completed -> pending
    completed = op_client.patch("/api/v1/requests/CHAR-PT1-001/status")
    assert completed.status_code == 200
    assert completed.json()["data"]["status"] == "completed"
    assert completed.json()["data"]["completed_by_username"] == "op_char_pt1"

    reopened = op_client.patch("/api/v1/requests/CHAR-PT1-001/status")
    assert reopened.status_code == 200
    assert reopened.json()["data"]["status"] == "pending"
    assert reopened.json()["data"]["completed_by"] is None


def test_common_http_error_envelopes():
    anon = TestClient(app)
    unauth = anon.get("/api/v1/requests")
    assert unauth.status_code == 401
    assert unauth.json()["success"] is False
    assert unauth.json()["error"]["code"] == "UNAUTHORIZED"

    bad_body = anon.post("/api/v1/auth/login", json={})
    assert bad_body.status_code == 422
    assert bad_body.json()["success"] is False
    assert bad_body.json()["error"]["code"] == "VALIDATION_ERROR"
