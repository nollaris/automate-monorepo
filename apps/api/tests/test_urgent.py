"""Integration tests for urgent requests API, ref_no auto-matching, and datetime hydration."""

import os

from fastapi.testclient import TestClient

from app import database as db
from app.main import app


def _login_admin(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={
            "username": "admin",
            "password": os.environ.get("ADMIN_PASSWORD", "Admin@Automate2026"),
        },
    )
    assert res.status_code == 200, res.text
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _insert_portal_request(
    dsn: str,
    *,
    ref_no: str,
    name_th: str = "นายสมชาย ใจดี",
    employee_id: str = "123456",
    req_type: str = "ขอ Username",
    status: str = "pending",
) -> int:
    import asyncio

    from sqlalchemy import text

    async def _do_insert() -> int:
        try:
            async with db.get_session_context(dsn) as session:
                res = await session.execute(
                    text(
                        """
                        INSERT INTO public.user_requests (ref_no, req_type, name_th, employee_id, status)
                        VALUES (:ref_no, :req_type, :name_th, :employee_id, :status)
                        RETURNING id
                        """
                    ),
                    {
                        "ref_no": ref_no,
                        "req_type": req_type,
                        "name_th": name_th,
                        "employee_id": employee_id,
                        "status": status,
                    },
                )
                req_id = int(res.scalar_one())
                await session.commit()
                return req_id
        finally:
            await db.dispose_engines(dsn)

    return asyncio.run(_do_insert())


def test_create_get_update_urgent_with_request_id(isolated_postgres_db):
    client = TestClient(app)
    headers = _login_admin(client)

    create_res = client.post(
        "/api/v1/urgent",
        headers=headers,
        json={
            "request_id": "ITUPTP-26-00999",
            "req_type": "ขอ Username",
            "name_th": "นายทดสอบ เร่งด่วน",
            "name_en": "Test Urgent",
            "employee_id": "998877",
            "hospital_ids": [],
            "account_codes": ["AD"],
        },
    )
    assert create_res.status_code == 200, create_res.text
    created = create_res.json()["data"]
    assert created["request_id"] == "ITUPTP-26-00999"
    assert created["name_th"] == "นายทดสอบ เร่งด่วน"
    assert created["created_at"]
    assert created["updated_at"]
    assert created["match_status"] == "unmatched"

    urgent_id = created["id"]

    # Fetch back from DB to confirm transaction committed
    get_res = client.get(f"/api/v1/urgent/{urgent_id}", headers=headers)
    assert get_res.status_code == 200, get_res.text
    fetched = get_res.json()["data"]
    assert fetched["request_id"] == "ITUPTP-26-00999"
    assert fetched["urgent_code"] == created["urgent_code"]

    # Search by request_id
    list_res = client.get(
        "/api/v1/urgent",
        headers=headers,
        params={"q": "00999"},
    )
    assert list_res.status_code == 200, list_res.text
    items = list_res.json()["data"]
    assert len(items) == 1
    assert items[0]["id"] == urgent_id

    # Update request_id later
    patch_res = client.patch(
        f"/api/v1/urgent/{urgent_id}",
        headers=headers,
        json={"request_id": "ITUPTP-26-01000"},
    )
    assert patch_res.status_code == 200, patch_res.text
    updated = patch_res.json()["data"]
    assert updated["request_id"] == "ITUPTP-26-01000"


def test_complete_urgent_with_password_set(isolated_postgres_db):
    client = TestClient(app)
    headers = _login_admin(client)

    create_res = client.post(
        "/api/v1/urgent",
        headers=headers,
        json={
            "req_type": "ขอ Reset Password",
            "name_th": "นางสาวทดสอบ รหัสผ่าน",
            "employee_id": "554433",
            "hospital_ids": [],
            "account_codes": ["AD"],
        },
    )
    assert create_res.status_code == 200, create_res.text
    urgent_id = create_res.json()["data"]["id"]

    pw_res = client.put(
        f"/api/v1/urgent/{urgent_id}/password",
        headers=headers,
        json={"password": "TempPassword#2026", "retention_days": 30},
    )
    assert pw_res.status_code == 200, pw_res.text
    assert pw_res.json()["data"]["has_password"] is True

    # Regression: completing with an existing password used to compare str vs datetime
    status_res = client.patch(
        f"/api/v1/urgent/{urgent_id}/status",
        headers=headers,
        json={"status": "completed"},
    )
    assert status_res.status_code == 200, status_res.text
    done = status_res.json()["data"]
    assert done["status"] == "completed"
    assert done["completed_at"]
    assert done["password_expires_at"]


def test_ref_no_auto_match_and_check_ref_alert(isolated_postgres_db):
    portal_req_id = _insert_portal_request(
        isolated_postgres_db,
        ref_no="ITUPTP-26-00501",
        status="completed",
    )

    client = TestClient(app)
    headers = _login_admin(client)

    check_res = client.get(
        "/api/v1/urgent/check-ref",
        headers=headers,
        params={"ref_no": "ituptp-26-00501"},
    )
    assert check_res.status_code == 200, check_res.text
    check_data = check_res.json()["data"]
    assert check_data["found"] is True
    assert check_data["already_completed"] is True
    assert check_data["request"]["id"] == portal_req_id

    # Creating urgent request with matching request_id auto-links matched_request_id FK
    create_res = client.post(
        "/api/v1/urgent",
        headers=headers,
        json={
            "request_id": "ITUPTP-26-00501",
            "req_type": "ขอ Username",
            "name_th": "นายสมชาย ใจดี",
            "hospital_ids": [],
            "account_codes": [],
        },
    )
    assert create_res.status_code == 200, create_res.text
    created = create_res.json()["data"]
    assert created["match_status"] == "matched"
    assert created["matched_request_id"] == portal_req_id
    assert created["matched_request"]["ref_no"] == "ITUPTP-26-00501"
    assert created["matched_request"]["status"] == "completed"

    # Checking ref again excluding self returns no other urgent match; without exclude returns urgent_code
    check_other = client.get(
        "/api/v1/urgent/check-ref",
        headers=headers,
        params={"ref_no": "ITUPTP-26-00501"},
    )
    assert check_other.status_code == 200
    assert (
        check_other.json()["data"]["already_matched_urgent_code"]
        == created["urgent_code"]
    )
    check_self = client.get(
        "/api/v1/urgent/check-ref",
        headers=headers,
        params={
            "ref_no": "ITUPTP-26-00501",
            "exclude_urgent_id": created["id"],
        },
    )
    assert check_self.status_code == 200
    assert check_self.json()["data"]["already_matched_urgent_code"] is None


def test_post_sync_match_by_request_id_without_employee_id(isolated_postgres_db):
    client = TestClient(app)
    headers = _login_admin(client)

    # Urgent request created BEFORE portal sync, with request_id only (no employee_id)
    create_res = client.post(
        "/api/v1/urgent",
        headers=headers,
        json={
            "request_id": "ITUPTP-26-00777",
            "name_th": "นายรอดำเนินการ ซิงก์",
            "hospital_ids": [],
            "account_codes": [],
        },
    )
    assert create_res.status_code == 200, create_res.text
    urgent_id = create_res.json()["data"]["id"]
    assert create_res.json()["data"]["match_status"] == "unmatched"

    # Portal sync later inserts the request
    portal_req_id = _insert_portal_request(
        isolated_postgres_db,
        ref_no="ITUPTP-26-00777",
        name_th="นายรอดำเนินการ ซิงก์",
        employee_id="",
        status="pending",
    )

    run_res = client.post("/api/v1/urgent/match/run", headers=headers)
    assert run_res.status_code == 200, run_res.text
    stats = run_res.json()["data"]
    assert stats["auto_matched"] == 1

    get_res = client.get(f"/api/v1/urgent/{urgent_id}", headers=headers)
    assert get_res.status_code == 200
    data = get_res.json()["data"]
    assert data["match_status"] == "matched"
    assert data["matched_request_id"] == portal_req_id


def test_create_urgent_with_email_and_initial_password(isolated_postgres_db):
    client = TestClient(app)
    headers = _login_admin(client)

    create_res = client.post(
        "/api/v1/urgent",
        headers=headers,
        json={
            "req_type": "ขอ Username",
            "name_th": "นายทดสอบ อีเมล",
            "employee_id": "112233",
            "provisioned_username": "test_email",
            "provisioned_email": "test.email@phyathai.com",
            "password": "InitPassword#2026",
            "hospital_ids": [],
            "account_codes": ["AD", "EMAIL"],
        },
    )
    assert create_res.status_code == 200, create_res.text
    created = create_res.json()["data"]
    assert created["provisioned_username"] == "test_email"
    assert created["provisioned_email"] == "test.email@phyathai.com"
    assert created["has_password"] is True
    assert created["password_expires_at"]
    assert "password" not in created

    urgent_id = created["id"]
    reveal_res = client.post(
        f"/api/v1/urgent/{urgent_id}/password/reveal",
        headers=headers,
    )
    assert reveal_res.status_code == 200, reveal_res.text
    assert reveal_res.json()["data"]["password"] == "InitPassword#2026"

    patch_res = client.patch(
        f"/api/v1/urgent/{urgent_id}",
        headers=headers,
        json={"provisioned_email": "updated.email@phyathai.com"},
    )
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.json()["data"]["provisioned_email"] == "updated.email@phyathai.com"
