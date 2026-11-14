import json
import os
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient
from werkzeug.security import generate_password_hash

from app import database as db
from app.main import app
from app.migrate import migrate_sqlite_to_postgres


def _build_legacy_sqlite_db(sqlite_path: Path) -> None:
    """Creates and populates a legacy SQLite automate.db covering all 6 tables."""
    conn = sqlite3.connect(str(sqlite_path))
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE user_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ref_no TEXT UNIQUE,
            req_type TEXT DEFAULT '',
            name_th TEXT DEFAULT '',
            name_en TEXT DEFAULT '',
            employee_id TEXT DEFAULT '',
            citizen_id TEXT DEFAULT '',
            position TEXT DEFAULT '',
            department_affil TEXT DEFAULT '',
            division TEXT DEFAULT '',
            department TEXT DEFAULT '',
            ad_account TEXT DEFAULT '',
            email_account TEXT DEFAULT '',
            ext_web_app TEXT DEFAULT '',
            internet_account TEXT DEFAULT '',
            vpn_account TEXT DEFAULT '',
            additional_info TEXT DEFAULT '',
            hospital TEXT DEFAULT '',
            status TEXT DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE system_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT DEFAULT '',
            role TEXT NOT NULL,
            must_change_password INTEGER DEFAULT 1,
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE user_sessions (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES system_users(id),
            device_info TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            revoked_at TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'active'
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE refresh_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL REFERENCES user_sessions(id),
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TIMESTAMP NOT NULL,
            revoked_at TIMESTAMP,
            replaced_by_token_id INTEGER REFERENCES refresh_tokens(id)
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            user_id INTEGER,
            username TEXT DEFAULT '',
            role TEXT DEFAULT '',
            action TEXT NOT NULL,
            target_type TEXT DEFAULT '',
            target_id TEXT DEFAULT '',
            details TEXT DEFAULT '',
            ip_address TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'success'
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE sync_history (
            id TEXT PRIMARY KEY,
            scope TEXT NOT NULL,
            source TEXT DEFAULT 'manual',
            status TEXT NOT NULL,
            records_count INTEGER DEFAULT 0,
            message TEXT DEFAULT '',
            triggered_by TEXT DEFAULT '',
            started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            finished_at TIMESTAMP,
            logs TEXT DEFAULT ''
        )
        """
    )

    # Seed users (including admin override and custom operator)
    cur.execute(
        """
        INSERT INTO system_users (id, username, password_hash, full_name, role, must_change_password, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            1,
            "admin",
            generate_password_hash("LegacyAdminPass123!"),
            "Legacy Admin",
            "admin",
            0,
            1,
            "2026-01-01 09:00:00",
            "2026-01-01 09:00:00",
        ),
    )
    cur.execute(
        """
        INSERT INTO system_users (id, username, password_hash, full_name, role, must_change_password, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            10,
            "migrated_op",
            generate_password_hash("MigratedOp123!"),
            "Migrated Operator",
            "operator",
            0,
            1,
            "2026-01-02 10:00:00",
            "2026-01-02 10:00:00",
        ),
    )

    # Seed Thai user requests (with ref_no and NULL ref_no)
    cur.execute(
        """
        INSERT INTO user_requests (
            id, ref_no, req_type, name_th, name_en, employee_id, citizen_id,
            position, department_affil, division, department,
            ad_account, email_account, ext_web_app, internet_account,
            vpn_account, additional_info, hospital, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            5,
            "ITUPTP-26-00999",
            "ขอ Username",
            "นาย สมชาย ใจดี",
            "Mr. Somchai Jaidee",
            "EMP-999",
            "1100501234567",
            "แพทย์",
            "ฝ่ายการแพทย์",
            "อายุรกรรม",
            "ผู้ป่วยนอก",
            "Y",
            "Y",
            "Y",
            "Y",
            "",
            "ข้อมูลทดสอบ",
            "โรงพยาบาลพญาไท 1",
            "completed",
            "2026-01-03 08:30:00",
            "2026-01-03 08:45:00",
        ),
    )
    cur.execute(
        """
        INSERT INTO user_requests (
            id, ref_no, req_type, name_th, name_en, employee_id, status, created_at, updated_at
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            6,
            "ขอ Reset Password",
            "นางสาว สุดา รักไทย",
            "Ms. Suda Rakthai",
            "EMP-998",
            "pending",
            "2026-01-03 09:00:00",
            "2026-01-03 09:00:00",
        ),
    )

    # Seed user sessions
    cur.execute(
        """
        INSERT INTO user_sessions (id, user_id, device_info, created_at, expires_at, revoked_at, status)
        VALUES (?, ?, ?, ?, ?, NULL, 'active')
        """,
        (
            "sess-legacy-001",
            10,
            "pytest-browser",
            "2026-01-05 10:00:00",
            "2026-01-12 10:00:00",
        ),
    )

    # Seed refresh token rotation chain (token 1 replaced by token 2)
    cur.execute(
        """
        INSERT INTO refresh_tokens (id, session_id, token_hash, expires_at, revoked_at, replaced_by_token_id)
        VALUES (?, ?, ?, ?, ?, NULL)
        """,
        (
            1,
            "sess-legacy-001",
            "hash_token_2_active",
            "2026-01-12 10:00:00",
            None,
        ),
    )
    cur.execute(
        """
        INSERT INTO refresh_tokens (id, session_id, token_hash, expires_at, revoked_at, replaced_by_token_id)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            2,
            "sess-legacy-001",
            "hash_token_1_rotated",
            "2026-01-12 10:00:00",
            "2026-01-05 11:00:00",
            1,
        ),
    )

    # Seed audit logs
    cur.execute(
        """
        INSERT INTO audit_logs (id, timestamp, user_id, username, role, action, target_type, target_id, details, ip_address, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            42,
            "2026-01-05 12:00:00",
            10,
            "migrated_op",
            "operator",
            "LEGACY_ACTION",
            "request",
            "ITUPTP-26-00999",
            '{"source": "sqlite"}',
            "127.0.0.1",
            "success",
        ),
    )

    # Seed sync history
    cur.execute(
        """
        INSERT INTO sync_history (id, scope, source, status, records_count, message, triggered_by, started_at, finished_at, logs)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "sync-legacy-1",
            "paolo",
            "manual",
            "completed",
            15,
            "Synced 15 legacy items",
            "migrated_op",
            "2026-01-04 07:00:00",
            "2026-01-04 07:05:00",
            "step 1\nstep 2",
        ),
    )

    conn.commit()
    conn.close()


def test_live_migration_skips_missing_or_empty_sqlite(tmp_path: Path):
    missing = tmp_path / "does_not_exist.db"
    res1 = migrate_sqlite_to_postgres(sqlite_path=str(missing), quiet=True)
    assert res1["status"] == "skipped"
    assert res1["reason"] == "sqlite_file_not_found"

    empty = tmp_path / "empty.db"
    empty.write_bytes(b"")
    res2 = migrate_sqlite_to_postgres(sqlite_path=str(empty), quiet=True)
    assert res2["status"] == "skipped"
    assert res2["reason"] == "sqlite_file_empty"


def test_live_migration_dry_run_rolls_back(tmp_path: Path):
    legacy_db = tmp_path / "legacy_dry_run.db"
    _build_legacy_sqlite_db(legacy_db)

    res = migrate_sqlite_to_postgres(
        sqlite_path=str(legacy_db),
        dry_run=True,
        archive_marker=True,
        quiet=True,
    )
    assert res["status"] == "dry_run"
    assert res["tables"]["user_requests"]["source"] == 2
    assert res["tables"]["user_requests"]["verified"] is True
    assert not os.path.exists(f"{legacy_db}.migrated")

    # Ensure rolled back: migrated records should not exist in target DB
    assert db.get_record_by_ref_no("ITUPTP-26-00999") is None
    assert db.get_user_by_username("migrated_op") is None


def test_live_migration_end_to_end_and_idempotent(tmp_path: Path):
    legacy_db = tmp_path / "legacy_automate.db"
    _build_legacy_sqlite_db(legacy_db)

    res1 = migrate_sqlite_to_postgres(
        sqlite_path=str(legacy_db),
        archive_marker=True,
        quiet=True,
    )
    assert res1["status"] == "completed"
    for table_name in (
        "system_users",
        "user_requests",
        "user_sessions",
        "refresh_tokens",
        "audit_logs",
        "sync_history",
    ):
        assert res1["tables"][table_name]["verified"] is True

    # Verify marker receipt created
    marker_path = Path(f"{legacy_db}.migrated")
    assert marker_path.exists()
    marker_data = json.loads(marker_path.read_text(encoding="utf-8"))
    assert marker_data["status"] == "completed"

    # Verify migrated users & password overwrite for admin
    assert db.authenticate_user("admin", "LegacyAdminPass123!") is not None
    migrated_op = db.authenticate_user("migrated_op", "MigratedOp123!")
    assert migrated_op is not None
    assert migrated_op["role"] == "operator"

    # Verify migrated requests (including Thai text, status, hospital, and NULL ref_no)
    req = db.get_record_by_ref_no("ITUPTP-26-00999")
    assert req is not None
    assert req["ชื่อผู้ขอ (ภาษาไทย)"] == "นาย สมชาย ใจดี"
    assert req["โรงพยาบาล"] == "โรงพยาบาลพญาไท 1"
    assert req["status"] == "completed"
    all_reqs = db.get_all_records()
    assert len(all_reqs) == 2

    # Verify session & refresh token rotation link preserved
    sess = db.get_session("sess-legacy-001")
    assert sess is not None
    assert sess["user_id"] == migrated_op["id"]
    rt1 = db.get_refresh_token("hash_token_1_rotated")
    rt2 = db.get_refresh_token("hash_token_2_active")
    assert rt1 is not None and rt2 is not None
    assert rt1["replaced_by_token_id"] == rt2["id"]

    # Verify audit logs & sync history
    logs, total_logs = db.get_audit_logs(action="LEGACY_ACTION")
    assert total_logs == 1
    assert logs[0]["id"] == 42
    assert logs[0]["user_id"] == migrated_op["id"]

    history = db.get_sync_history()
    assert any(h["id"] == "sync-legacy-1" and h["records_count"] == 15 for h in history)

    # Re-run migration: must be idempotent (no duplicate rows)
    res2 = migrate_sqlite_to_postgres(
        sqlite_path=str(legacy_db),
        archive_marker=False,
        quiet=True,
    )
    assert res2["status"] == "completed"
    assert len(db.get_all_records()) == 2

    # Verify subsequent inserts succeed without sequence collision
    new_uid = db.create_user(
        username="post_migrate_user",
        password="PostMigrate123!",
        full_name="Post Migrate",
        role="audit",
    )
    assert new_uid > 0
    new_log_id = db.record_audit_log(action="POST_MIGRATE_CHECK", username="admin")
    assert new_log_id > 42
    assert db.save_or_update_record({"Ref No": "ITUPTP-26-01000", "ประเภทการขอ": "ใหม่"})


def test_startup_auto_migration_runs_once(tmp_path: Path, monkeypatch):
    legacy_db = tmp_path / "startup_legacy.db"
    _build_legacy_sqlite_db(legacy_db)

    monkeypatch.setattr("app.config.AUTO_MIGRATE_SQLITE", True)
    monkeypatch.setattr("app.config.LEGACY_SQLITE_PATH", str(legacy_db))

    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200

    assert os.path.exists(f"{legacy_db}.migrated")
    assert db.get_record_by_ref_no("ITUPTP-26-00999") is not None
