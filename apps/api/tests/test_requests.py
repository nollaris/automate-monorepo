import os

from fastapi.testclient import TestClient

from app import database as db
from app.main import app
from app.routers.requests import (
    clean_english_name,
    generate_username_candidates,
)


def test_clean_english_name_titles_and_credentials():
    cases = [
        ("Adjunct Assoc.Prof.Dr.John Doe", "John Doe"),
        ("Assoc.Prof.Dr.John Doe", "John Doe"),
        ("Asst.Prof.Dr. Jane Smith", "Jane Smith"),
        ("Prof. Dr. Somchai", "Somchai"),
        ("Dr.John Doe", "John Doe"),
        ("Doctor John Doe", "John Doe"),
        ("Mr. Somchai Prasert", "Somchai Prasert"),
        ("Mrs. Somying Sukjai", "Somying Sukjai"),
        ("Ms. Jane Doe", "Jane Doe"),
        ("Miss Jane", "Jane"),
        ("Khun Somying", "Somying"),
        ("Clinical Prof. Dr. Somsak", "Somsak"),
        ("Pol.Gen. Somyot", "Somyot"),
        ("Gen. Prayut", "Prayut"),
        ("John Doe, M.D.", "John Doe"),
        ("Jane Smith Ph.D.", "Jane Smith"),
        ("Dr. Jane Smith M.D., Ph.D.", "Jane Smith"),
        ("Drew Barrymore", "Drew Barrymore"),
        ("Missy Elliott", "Missy Elliott"),
    ]
    for raw, expected in cases:
        assert clean_english_name(raw) == expected, f"Failed on {raw}"


def test_generate_username_candidates():
    # Multi-title case
    candidates = generate_username_candidates(
        "Adjunct Assoc.Prof.Dr.John Doe", "EMP001"
    )
    assert candidates[0] == "john_doe"
    assert "adjunct" not in candidates[0]
    assert "assoc" not in candidates[0]

    # Glued title case
    candidates = generate_username_candidates("Assoc.Prof.Dr.Jane Smith", "EMP002")
    assert candidates[0] == "jane_smi"

    # Preserves names starting with Dr or Miss like Drew or Missy
    candidates = generate_username_candidates("Drew Barrymore", "EMP003")
    assert candidates[0] == "drew_bar"

    candidates = generate_username_candidates("Missy Elliott", "EMP004")
    assert candidates[0] == "missy_ell"

    # Empty / No Data fallback
    assert generate_username_candidates("", "EMP999") == ["emp999"]
    assert generate_username_candidates("No Data", "EMP123") == ["emp123"]
    assert generate_username_candidates("-", "EMP123") == ["emp123"]
    assert generate_username_candidates("0000", "EMP123") == ["emp123"]
    assert generate_username_candidates("No Data", "No Data") == ["user.gen"]
    assert generate_username_candidates("No Data", "0000") == ["user.gen"]


async def test_candidates_endpoint():
    from sqlalchemy import text

    await db.init_db()

    ref_no = "REQ-TEST-002"
    emp_id = "EMP789"
    name_en = "John Doeasdas"

    async with db.get_session_context() as session:
        await session.execute(
            text(
                """
                INSERT INTO public.user_requests (ref_no, name_en, employee_id)
                VALUES (:ref_no, :name_en, :emp_id)
                """
            ),
            {"ref_no": ref_no, "name_en": name_en, "emp_id": emp_id},
        )
        await session.commit()

    record = await db.get_record_by_ref_no(ref_no)
    assert record is not None
    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    assert candidates[0] == "john_doe"
    assert candidates[1] == "john_doa"
    assert candidates[2] == "john_dos"


def test_get_paginated_records_scope_and_hospital_filters():
    db.init_db()

    db.save_or_update_record(
        {
            "Ref No": "REQ-FILTER-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Alice One",
            "Domain Phyathai (AD)": "Y",
            "E-mail (มีค่าใช้จ่าย)": "N",
            "โรงพยาบาล": "โรงพยาบาลพญาไท 1",
        }
    )
    db.save_or_update_record(
        {
            "Ref No": "REQ-FILTER-002",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Bob Two",
            "Domain Phyathai (AD)": "N",
            "E-mail (มีค่าใช้จ่าย)": "Y",
            "โรงพยาบาล": "โรงพยาบาลพญาไท นวมินทร์",
        }
    )

    ad_results = db.get_paginated_records(scope_filter="ad")
    ad_refs = [r["Ref No"] for r in ad_results["records"]]
    assert "REQ-FILTER-001" in ad_refs
    assert "REQ-FILTER-002" not in ad_refs

    email_results = db.get_paginated_records(scope_filter="email")
    email_refs = [r["Ref No"] for r in email_results["records"]]
    assert "REQ-FILTER-002" in email_refs
    assert "REQ-FILTER-001" not in email_refs

    ptn_results = db.get_paginated_records(hospital_filter="PTN")
    ptn_refs = [r["Ref No"] for r in ptn_results["records"]]
    assert "REQ-FILTER-002" in ptn_refs
    assert "REQ-FILTER-001" not in ptn_refs


def test_auto_assign_by_hospital_and_operator_scoped_visibility():
    db.init_db()
    pt1_user_id = db.create_user(
        username="op_pt1",
        password="Strong@Password1",
        full_name="Operator PT1",
        role="operator",
        must_change_password=False,
        hospital_codes=["PT1"],
    )
    pt2_user_id = db.create_user(
        username="op_pt2",
        password="Strong@Password1",
        full_name="Operator PT2",
        role="operator",
        must_change_password=False,
        hospital_codes=["PT2"],
    )

    db.save_or_update_record(
        {
            "Ref No": "ITU-PT1-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "PT1 User",
            "Domain Phyathai (AD)": "Y",
            "โรงพยาบาล": "PT1",
        }
    )
    db.save_or_update_record(
        {
            "Ref No": "ITU-PT2-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "PT2 User",
            "Domain Phyathai (AD)": "Y",
            "โรงพยาบาล": "PT2",
        }
    )

    pt1_records = db.get_all_records(assigned_user_id=pt1_user_id)
    assert [r["Ref No"] for r in pt1_records] == ["ITU-PT1-001"]
    assert [a["username"] for a in pt1_records[0]["assignees"]] == ["op_pt1"]

    pt2_records = db.get_all_records(assigned_user_id=pt2_user_id)
    assert [r["Ref No"] for r in pt2_records] == ["ITU-PT2-001"]

    op1_client = TestClient(app)
    login_res = op1_client.post(
        "/api/v1/auth/login",
        json={"username": "op_pt1", "password": "Strong@Password1"},
    )
    assert login_res.status_code == 200, login_res.text

    list_res = op1_client.get("/api/v1/requests")
    assert list_res.status_code == 200, list_res.text
    assert [r["Ref No"] for r in list_res.json()["data"]] == ["ITU-PT1-001"]

    forbidden_detail = op1_client.get("/api/v1/requests/ITU-PT2-001")
    assert forbidden_detail.status_code == 403

    allowed_detail = op1_client.get("/api/v1/requests/ITU-PT1-001")
    assert allowed_detail.status_code == 200


def test_backfill_unassigned_requests():
    db.init_db()
    db.save_or_update_record(
        {
            "Ref No": "ITU-BACKFILL-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Backfill User",
            "Domain Phyathai (AD)": "Y",
            "โรงพยาบาล": "PT1",
        }
    )
    pt1_user_id = db.create_user(
        username="op_pt1_backfill",
        password="Strong@Password1",
        full_name="Operator PT1 Backfill",
        role="operator",
        must_change_password=False,
        hospital_codes=["PT1"],
    )
    assert db.get_all_records(assigned_user_id=pt1_user_id) == []

    assigned_count = db.backfill_unassigned_requests()
    assert assigned_count >= 1
    assert [r["Ref No"] for r in db.get_all_records(assigned_user_id=pt1_user_id)] == [
        "ITU-BACKFILL-001"
    ]


def test_export_csv_neutralizes_formula_injection():
    csv_text = db.export_records_to_csv_string(
        [
            {
                "Ref No": "ITU-CSV-001",
                "ชื่อผู้ขอ (ภาษาไทย)": "=CMD|'/C calc'!A0",
                "ชื่อผู้ขอ (ภาษาอังกฤษ)": "+1+1",
                "ตำแหน่ง": "-2+3",
                "แผนก": "@SUM(A1:A2)",
            }
        ]
    )
    assert "'=CMD|'/C calc'!A0" in csv_text
    assert "'+1+1" in csv_text
    assert "'-2+3" in csv_text
    assert "'@SUM(A1:A2)" in csv_text


def test_export_endpoint_streams_utf8_bom_csv():
    db.save_or_update_record(
        {
            "Ref No": "ITU-EXP-001",
            "ชื่อผู้ขอ (ภาษาไทย)": "=1+1",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Export User",
        }
    )
    test_client = TestClient(app)
    login_res = test_client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]},
    )
    assert login_res.status_code == 200

    res = test_client.get("/api/v1/exports")
    assert res.status_code == 200
    assert res.content.startswith(b"\xef\xbb\xbf")
    text = res.content.decode("utf-8-sig")
    assert "ITU-EXP-001" in text
    assert "'=1+1" in text


def test_request_detail_and_status_lookup_by_primary_key_id():
    db.save_or_update_record(
        {
            "Ref No": "ITU-PK-001",
            "ชื่อผู้ขอ (ภาษาไทย)": "ทดสอบ ไอดี",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Primary Key User",
        }
    )
    rec = db.get_record_by_ref_no("ITU-PK-001")
    assert rec is not None
    req_id = rec["id"]
    assert isinstance(req_id, int)

    test_client = TestClient(app)
    login_res = test_client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]},
    )
    assert login_res.status_code == 200

    detail_res = test_client.get(f"/api/v1/requests/{req_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["data"]["record"]["Ref No"] == "ITU-PK-001"

    patch_res = test_client.patch(f"/api/v1/requests/{req_id}/status")
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["status"] == "completed"

    trails_res = test_client.get(f"/api/v1/requests/{req_id}/audit-trails")
    assert trails_res.status_code == 200


def _login_as(username: str, password: str) -> TestClient:
    client = TestClient(app)
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200, res.text
    return client


def test_patch_requester_rbac_and_completed_rules():
    db.init_db()
    db.create_user(
        username="op_edit_pt1",
        password="Strong@Password1",
        full_name="Operator Edit PT1",
        role="operator",
        must_change_password=False,
        hospital_codes=["PT1"],
    )
    db.create_user(
        username="audit_viewer",
        password="Strong@Password1",
        full_name="Audit Viewer",
        role="audit",
        must_change_password=False,
    )
    db.save_or_update_record(
        {
            "Ref No": "ITU-EDIT-PT1",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Original PT1",
            "โรงพยาบาล": "PT1",
        }
    )
    db.save_or_update_record(
        {
            "Ref No": "ITU-EDIT-PT2",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Original PT2",
            "โรงพยาบาล": "PT2",
        }
    )

    op_client = _login_as("op_edit_pt1", "Strong@Password1")
    audit_client = _login_as("audit_viewer", "Strong@Password1")
    admin_client = _login_as("admin", os.environ["ADMIN_PASSWORD"])

    # Audit role gets 403
    assert (
        audit_client.patch(
            "/api/v1/requests/ITU-EDIT-PT1", json={"name_en": "Blocked Audit"}
        ).status_code
        == 403
    )

    # Operator cannot edit unassigned hospital request
    assert (
        op_client.patch(
            "/api/v1/requests/ITU-EDIT-PT2", json={"name_en": "Blocked Op"}
        ).status_code
        == 403
    )

    # Operator can edit authorized pending request
    ok_res = op_client.patch(
        "/api/v1/requests/ITU-EDIT-PT1", json={"name_en": "Updated By Op"}
    )
    assert ok_res.status_code == 200, ok_res.text
    assert ok_res.json()["data"]["record"]["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Updated By Op"

    # Complete request -> operator gets 403, admin can still edit
    assert admin_client.patch("/api/v1/requests/ITU-EDIT-PT1/status").status_code == 200
    assert (
        op_client.patch(
            "/api/v1/requests/ITU-EDIT-PT1", json={"name_en": "Blocked Completed"}
        ).status_code
        == 403
    )
    admin_ok = admin_client.patch(
        "/api/v1/requests/ITU-EDIT-PT1", json={"name_en": "Updated By Admin"}
    )
    assert admin_ok.status_code == 200, admin_ok.text
    assert admin_ok.json()["data"]["record"]["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Updated By Admin"


def test_patch_requester_validation_and_allowlist():
    db.init_db()
    db.save_or_update_record(
        {
            "Ref No": "ITU-VAL-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Validation User",
            "โรงพยาบาล": "PT1",
        }
    )
    admin_client = _login_as("admin", os.environ["ADMIN_PASSWORD"])

    # Disallowed fields must be rejected by Pydantic extra='forbid'
    for bad_body in (
        {"ref_no": "ITU-HACK"},
        {"status": "completed"},
        {"created_at": "2020-01-01T00:00:00Z"},
        {"citizen_id": "12345"},
        {"citizen_id": "•••••••••1234"},
    ):
        res = admin_client.patch("/api/v1/requests/ITU-VAL-001", json=bad_body)
        assert res.status_code == 422, (
            f"Expected 422 for {bad_body}, got {res.status_code}"
        )

    # Empty update body returns 400
    empty_res = admin_client.patch("/api/v1/requests/ITU-VAL-001", json={})
    assert empty_res.status_code == 400


def test_patch_requester_locks_changed_fields_masks_audit_and_sync_preserves_locked():
    db.init_db()
    original_cid = "1101700203451"
    updated_cid = "1101700203999"
    db.save_or_update_record(
        {
            "Ref No": "ITU-LOCK-001",
            "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย เดิม",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Somchai Old",
            "รหัสพนักงานผู้ขอ": "EMP001",
            "เลขที่บัตรประชาชน": original_cid,
            "ตำแหน่ง": "Analyst",
            "แผนก": "IT",
            "โรงพยาบาล": "PT1",
        }
    )

    admin_client = _login_as("admin", os.environ["ADMIN_PASSWORD"])
    # Send one unchanged field (name_en) and two changed fields (name_th, citizen_id)
    patch_res = admin_client.patch(
        "/api/v1/requests/ITU-LOCK-001",
        json={
            "name_en": "Somchai Old",
            "name_th": "สมชาย แก้ด้วยมือ",
            "citizen_id": updated_cid,
        },
    )
    assert patch_res.status_code == 200, patch_res.text
    record = patch_res.json()["data"]["record"]
    locked = set(record["manually_edited_fields"])

    # Only actually changed fields are locked (name_en unchanged -> NOT locked)
    assert "name_th" in locked
    assert "name_en" not in locked
    assert {"citizen_id", "citizen_id_hash", "citizen_id_last4"}.issubset(locked)
    assert record["citizen_id_last4"] == "3999"

    # Recomputed citizen_id_hash matches compute_citizen_id_hmac
    import asyncio

    from sqlalchemy import text

    expected_hash, expected_last4 = db.compute_citizen_id_hmac(updated_cid)

    async def _fetch_row():
        async with db.get_session_context() as session:
            return (
                (
                    await session.execute(
                        text(
                            "SELECT citizen_id_hash, citizen_id_last4 FROM public.user_requests WHERE ref_no = :ref_no"
                        ),
                        {"ref_no": "ITU-LOCK-001"},
                    )
                )
                .mappings()
                .first()
            )

    db_row = asyncio.run(_fetch_row())
    assert db_row["citizen_id_hash"] == expected_hash
    assert db_row["citizen_id_last4"] == expected_last4

    # Audit log masks citizen_id to last 4 digits only (never stores full number)
    logs_res = db.get_audit_logs(search_query="ITU-LOCK-001", limit=10)
    req_update_logs = [
        item
        for item in logs_res["logs"]
        if item["action"] == "REQUEST_REQUESTER_UPDATE"
    ]
    assert len(req_update_logs) == 1
    details_str = str(req_update_logs[0]["details"])
    assert original_cid not in details_str
    assert updated_cid not in details_str
    assert "3451" in details_str
    assert "3999" in details_str

    # Subsequent sync/upload batch must NOT overwrite locked fields, but updates unlocked ones
    db.save_or_update_batch(
        [
            {
                "Ref No": "ITU-LOCK-001",
                "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย จากซิงก์",
                "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Somchai Synced",
                "เลขที่บัตรประชาชน": "1101700203111",
                "ตำแหน่ง": "Senior Analyst",
                "โรงพยาบาล": "PT1",
            }
        ]
    )
    after_sync = db.get_record_by_ref_no("ITU-LOCK-001")
    assert after_sync is not None
    assert after_sync["ชื่อผู้ขอ (ภาษาไทย)"] == "สมชาย แก้ด้วยมือ"
    assert after_sync["เลขที่บัตรประชาชน"] == updated_cid
    assert after_sync["citizen_id_last4"] == "3999"
    # Unlocked fields still updated by sync/upload
    assert after_sync["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Somchai Synced"
    assert after_sync["ตำแหน่ง"] == "Senior Analyst"
