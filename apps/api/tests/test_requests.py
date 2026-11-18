from app import database as db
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


def test_candidates_endpoint():
    # Verify candidate generation works directly from request record without accounts table
    db.init_db()

    ref_no = "REQ-TEST-002"
    emp_id = "EMP789"
    name_en = "John Doeasdas"

    conn = db.get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO user_requests (ref_no, name_en, employee_id)
        VALUES (%s, %s, %s)
        """,
        (ref_no, name_en, emp_id),
    )
    conn.commit()
    conn.close()

    record = db.get_record_by_ref_no(ref_no)
    assert record is not None
    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    assert candidates[0] == "john_doe"
    assert candidates[1] == "john_doa"
    assert candidates[2] == "john_dos"


def test_get_paginated_records_scope_and_hospital_filters():
    db.init_db()

    db.save_record(
        {
            "Ref No": "REQ-FILTER-001",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Alice One",
            "Domain Phyathai (AD)": "Y",
            "E-mail (มีค่าใช้จ่าย)": "N",
            "โรงพยาบาล": "โรงพยาบาลพญาไท 1",
        }
    )
    db.save_record(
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

    pyn_results = db.get_paginated_records(hospital_filter="PYN")
    pyn_refs = [r["Ref No"] for r in pyn_results["records"]]
    assert "REQ-FILTER-002" in pyn_refs
    assert "REQ-FILTER-001" not in pyn_refs

