from app import database as db
from app.routers.requests import (
    TITLE_PREFIXES,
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
    candidates = generate_username_candidates("Adjunct Assoc.Prof.Dr.John Doe", "EMP001")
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

    # Empty name fallback
    candidates = generate_username_candidates("", "EMP999")
    assert candidates == ["emp999"]


def test_auto_heal_tainted_account(tmp_path):
    # Setup temporary test database
    db_file = str(tmp_path / "test_autoheal.db")
    db.init_db(db_file)

    ref_no = "REQ-TEST-001"
    emp_id = "EMP123"
    name_en = "Adjunct Assoc.Prof.Dr.John Doe"

    # Insert request record into database
    conn = db.get_db_connection(db_file)
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO user_requests (ref_no, name_en, employee_id)
        VALUES (?, ?, ?)
        """,
        (ref_no, name_en, emp_id),
    )
    conn.commit()

    # Insert an existing tainted account record (e.g. from legacy logic)
    db.save_or_update_request_account(
        ref_no=ref_no,
        username="adjunct_ass",
        domain="phyathai.local",
        status="active",
        created_by="system",
        db_path=db_file,
    )

    account = db.get_request_account(ref_no, db_path=db_file)
    assert account is not None
    assert account["username"] == "adjunct_ass"

    # Simulate get_or_create_account auto-heal logic
    uname = account["username"].lower()
    is_tainted = any(uname.startswith(prefix) for prefix in TITLE_PREFIXES)
    assert is_tainted is True

    # When auto-healed:
    record = db.get_record_by_ref_no(ref_no, db_path=db_file)
    candidates = generate_username_candidates(
        record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", ""), record.get("รหัสพนักงานผู้ขอ", "")
    )
    chosen_username = candidates[0]
    assert chosen_username == "john_doe"

    db.save_or_update_request_account(
        ref_no=ref_no,
        username=chosen_username,
        domain=account.get("domain", ""),
        status=account.get("status", "active"),
        created_by="system",
        db_path=db_file,
    )

    healed_account = db.get_request_account(ref_no, db_path=db_file)
    assert healed_account["username"] == "john_doe"
