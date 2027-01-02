"""Tests for admin-only Hospital Site CRUD, pattern matching, and auto-creation removal."""

from fastapi.testclient import TestClient

from app import database as db


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200, res.text
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_hospitals_rbac_blocks_operator_and_audit(
    client: TestClient, admin_headers: dict[str, str]
):
    op_headers = _login(client, "operator", "Operator@Automate2026")
    assert client.get("/api/v1/hospitals", headers=op_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/hospitals",
            headers=op_headers,
            json={"code": "TST", "name_th": "รพ. ทดสอบ", "hospital_group": "other"},
        ).status_code
        == 403
    )

    assert client.get("/api/v1/hospitals", headers=admin_headers).status_code == 200


def test_hospitals_crud_and_validation(
    client: TestClient, admin_headers: dict[str, str]
):
    # Create
    res = client.post(
        "/api/v1/hospitals",
        headers=admin_headers,
        json={
            "code": "tst1",
            "name_th": "รพ. ทดสอบ 1",
            "name_en": "Test Hospital 1",
            "hospital_group": "other",
            "name_patterns": ["โรงพยาบาลทดสอบ 1", "Test Hosp 1", "  "],
            "ref_no_patterns": ["ITUTST1-", r"^TST1-\d+$"],
            "is_active": True,
        },
    )
    assert res.status_code == 201, res.text
    created = res.json()["data"]
    hid = created["id"]
    assert created["code"] == "TST1"
    assert created["name_patterns"] == ["โรงพยาบาลทดสอบ 1", "Test Hosp 1"]
    assert created["ref_no_patterns"] == ["ITUTST1-", r"^TST1-\d+$"]

    # Duplicate code -> 409
    dup_res = client.post(
        "/api/v1/hospitals",
        headers=admin_headers,
        json={
            "code": "TST1",
            "name_th": "รพ. ซ้ำ",
            "hospital_group": "other",
        },
    )
    assert dup_res.status_code == 409

    # Invalid regex -> 400
    bad_re = client.post(
        "/api/v1/hospitals",
        headers=admin_headers,
        json={
            "code": "BAD",
            "name_th": "รพ. เรจิกซ์ผิด",
            "hospital_group": "other",
            "ref_no_patterns": ["[unclosed"],
        },
    )
    assert bad_re.status_code == 400

    # Update
    upd = client.put(
        f"/api/v1/hospitals/{hid}",
        headers=admin_headers,
        json={
            "code": "TST1",
            "name_th": "รพ. ทดสอบ 1 แก้ไข",
            "name_en": "Test Hospital 1 Updated",
            "hospital_group": "phyathai",
            "name_patterns": ["Alias ใหม่"],
            "ref_no_patterns": ["TST1NEW-"],
            "is_active": True,
        },
    )
    assert upd.status_code == 200, upd.text
    assert upd.json()["data"]["name_th"] == "รพ. ทดสอบ 1 แก้ไข"
    assert upd.json()["data"]["name_patterns"] == ["Alias ใหม่"]

    # Get single
    get_res = client.get(f"/api/v1/hospitals/{hid}", headers=admin_headers)
    assert get_res.status_code == 200
    assert get_res.json()["data"]["code"] == "TST1"

    # Delete unused hospital -> 200
    del_res = client.delete(f"/api/v1/hospitals/{hid}", headers=admin_headers)
    assert del_res.status_code == 200
    assert (
        client.get(f"/api/v1/hospitals/{hid}", headers=admin_headers).status_code == 404
    )


def test_unknown_hospital_is_not_auto_created(
    client: TestClient, admin_headers: dict[str, str]
):
    before = {h["code"] for h in db.list_hospitals()}

    saved = db.save_or_update_record(
        {
            "Ref No": "NOAUTO-26-00001",
            "ประเภทการขอ": "ขอ Username",
            "ชื่อผู้ขอ (ภาษาไทย)": "นาย ทดสอบ ไม่สร้างอัตโนมัติ",
            "โรงพยาบาล": "โรงพยาบาลปริศนาไม่มีในระบบ",
        }
    )
    assert saved is True

    after = {h["code"] for h in db.list_hospitals()}
    assert after == before
    assert not any(code.startswith("AUTO_") for code in after)

    rec = db.get_record_by_ref_no("NOAUTO-26-00001")
    assert rec is not None
    assert rec["hospitals"] == []


def test_pattern_matching_and_delete_restrict(
    client: TestClient, admin_headers: dict[str, str]
):
    created = client.post(
        "/api/v1/hospitals",
        headers=admin_headers,
        json={
            "code": "PAT1",
            "name_th": "รพ. แพทเทิร์น 1",
            "hospital_group": "paolo",
            "name_patterns": ["Paolo Pattern Branch"],
            "ref_no_patterns": ["ITUPAT1-", r"^P1REF-\d+$"],
            "is_active": True,
        },
    ).json()["data"]
    hid = created["id"]

    # Match by name alias
    db.save_or_update_record(
        {
            "Ref No": "ALIAS-26-0001",
            "ประเภทการขอ": "ขอ Username",
            "โรงพยาบาล": "Paolo Pattern Branch",
        }
    )
    rec_alias = db.get_record_by_ref_no("ALIAS-26-0001")
    assert rec_alias is not None
    assert [h["code"] for h in rec_alias["hospitals"]] == ["PAT1"]

    # Match by Ref No prefix when hospital label is empty
    db.save_or_update_record(
        {
            "Ref No": "ITUPAT1-26-0002",
            "ประเภทการขอ": "ขอ Username",
            "โรงพยาบาล": "",
        }
    )
    rec_prefix = db.get_record_by_ref_no("ITUPAT1-26-0002")
    assert rec_prefix is not None
    assert [h["code"] for h in rec_prefix["hospitals"]] == ["PAT1"]

    # Match by Ref No regex
    db.save_or_update_record(
        {
            "Ref No": "P1REF-999",
            "ประเภทการขอ": "ขอ Username",
            "โรงพยาบาล": "ไม่ตรงกับชื่อไหน",
        }
    )
    rec_regex = db.get_record_by_ref_no("P1REF-999")
    assert rec_regex is not None
    assert [h["code"] for h in rec_regex["hospitals"]] == ["PAT1"]

    # Deleting linked hospital must return 409 Conflict
    del_res = client.delete(f"/api/v1/hospitals/{hid}", headers=admin_headers)
    assert del_res.status_code == 409
