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


def test_admin_can_assign_hospitals_on_create_and_update():
    admin_client = TestClient(app)
    _login(admin_client, "admin", os.environ["ADMIN_PASSWORD"])

    create_res = admin_client.post(
        "/api/v1/users",
        json={
            "username": "pt1_owner",
            "password": "Strong@Password1",
            "full_name": "PT1 Owner",
            "role": "operator",
            "must_change_password": False,
            "hospital_codes": ["PT1", "PT2"],
        },
    )
    assert create_res.status_code == 201, create_res.text
    user_id = create_res.json()["data"]["user_id"]

    list_res = admin_client.get("/api/v1/users")
    assert list_res.status_code == 200, list_res.text
    created = next(u for u in list_res.json()["data"] if u["id"] == user_id)
    assert created["hospital_codes"] == ["PT1", "PT2"]

    update_res = admin_client.put(
        f"/api/v1/users/{user_id}",
        json={
            "full_name": "PT1 Owner Updated",
            "role": "operator",
            "is_active": True,
            "hospital_codes": ["PT1"],
        },
    )
    assert update_res.status_code == 200, update_res.text

    list_res_2 = admin_client.get("/api/v1/users")
    updated = next(u for u in list_res_2.json()["data"] if u["id"] == user_id)
    assert updated["hospital_codes"] == ["PT1"]


def test_update_user_hospitals_reassigns_and_removes_unheld_requests():
    from app import database as db

    db.init_db()
    admin_client = TestClient(app)
    _login(admin_client, "admin", os.environ["ADMIN_PASSWORD"])

    create_res = admin_client.post(
        "/api/v1/users",
        json={
            "username": "hosp_reassign_op",
            "password": "Strong@Password1",
            "full_name": "Reassign Operator",
            "role": "operator",
            "must_change_password": False,
            "hospital_codes": ["PT1"],
        },
    )
    assert create_res.status_code == 201, create_res.text
    user_id = create_res.json()["data"]["user_id"]

    db.save_or_update_record(
        {
            "Ref No": "ITU-REASSIGN-PT1",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "PT1 Request",
            "Domain Phyathai (AD)": "Y",
            "โรงพยาบาล": "PT1",
        }
    )
    db.save_or_update_record(
        {
            "Ref No": "ITU-REASSIGN-PT2",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "PT2 Request",
            "Domain Phyathai (AD)": "Y",
            "โรงพยาบาล": "PT2",
        }
    )

    assert [r["Ref No"] for r in db.get_all_records(assigned_user_id=user_id)] == [
        "ITU-REASSIGN-PT1"
    ]

    # Change responsible hospital from PT1 -> PT2
    update_res = admin_client.put(
        f"/api/v1/users/{user_id}",
        json={
            "full_name": "Reassign Operator",
            "role": "operator",
            "is_active": True,
            "hospital_codes": ["PT2"],
        },
    )
    assert update_res.status_code == 200, update_res.text

    # PT1 assignment should be removed and PT2 request should be assigned
    assert [r["Ref No"] for r in db.get_all_records(assigned_user_id=user_id)] == [
        "ITU-REASSIGN-PT2"
    ]
