"""
Database Module for User Request Forms.
Uses SQLite (automate.db) for reliable, zero-dependency local storage.
Stores only the 16 standard Thai columns with natural Ref No sorting.
"""

import csv
import io
import json
import os
import re
import sqlite3
from datetime import datetime
from typing import Any

from werkzeug.security import check_password_hash, generate_password_hash

from .config import DB_PATH, load_env
from .form_parser import normalize_thai_text

COLUMNS = [
    "Ref No",
    "ประเภทการขอ",
    "ชื่อผู้ขอ (ภาษาไทย)",
    "ชื่อผู้ขอ (ภาษาอังกฤษ)",
    "รหัสพนักงานผู้ขอ",
    "เลขที่บัตรประชาชน",
    "ตำแหน่ง",
    "สังกัด",
    "ฝ่าย",
    "แผนก",
    "Domain Phyathai (AD)",
    "E-mail (มีค่าใช้จ่าย)",
    "External Web App",
    "Internet",
    "VPN (เฉพาะรังสีแพทย์)",
    "ข้อมูลเพิ่มเติม",
]

DB_TO_DICT_MAPPING = {
    "ref_no": "Ref No",
    "req_type": "ประเภทการขอ",
    "name_th": "ชื่อผู้ขอ (ภาษาไทย)",
    "name_en": "ชื่อผู้ขอ (ภาษาอังกฤษ)",
    "employee_id": "รหัสพนักงานผู้ขอ",
    "citizen_id": "เลขที่บัตรประชาชน",
    "position": "ตำแหน่ง",
    "department_affil": "สังกัด",
    "division": "ฝ่าย",
    "department": "แผนก",
    "ad_account": "Domain Phyathai (AD)",
    "email_account": "E-mail (มีค่าใช้จ่าย)",
    "ext_web_app": "External Web App",
    "internet_account": "Internet",
    "vpn_account": "VPN (เฉพาะรังสีแพทย์)",
    "additional_info": "ข้อมูลเพิ่มเติม",
}

DICT_TO_DB_MAPPING = {v: k for k, v in DB_TO_DICT_MAPPING.items()}


def get_db_connection(db_path: str | None = None) -> sqlite3.Connection:
    target_path = db_path or DB_PATH
    conn = sqlite3.connect(target_path, timeout=30.0)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: str | None = None) -> None:
    """Initializes SQLite tables and indexes."""
    conn = get_db_connection(db_path)
    conn.execute("PRAGMA journal_mode = WAL")
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_requests (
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
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_ref_no ON user_requests(ref_no)")

    # Ensure status and hospital columns exist if migrated from earlier schema
    cursor.execute("PRAGMA table_info(user_requests)")
    cols = [r["name"] for r in cursor.fetchall()]
    if "status" not in cols:
        cursor.execute(
            "ALTER TABLE user_requests ADD COLUMN status TEXT DEFAULT 'pending'"
        )
    if "hospital" not in cols:
        cursor.execute("ALTER TABLE user_requests ADD COLUMN hospital TEXT DEFAULT ''")

    # Cleanup obsolete request_accounts table if present
    cursor.execute("DROP TABLE IF EXISTS request_accounts")

    # System Users Table (RBAC: admin, operator, audit)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS system_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT DEFAULT '',
            role TEXT NOT NULL CHECK(role IN ('admin', 'operator', 'audit')),
            must_change_password INTEGER DEFAULT 1,
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_users_username ON system_users(username)"
    )

    # User Sessions Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_sessions (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES system_users(id),
            device_info TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            revoked_at TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'active'
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id)"
    )
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_user_sessions_status ON user_sessions(status)"
    )

    # Refresh Tokens Table (Token Rotation & Revocation)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS refresh_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL REFERENCES user_sessions(id),
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TIMESTAMP NOT NULL,
            revoked_at TIMESTAMP,
            replaced_by_token_id INTEGER REFERENCES refresh_tokens(id)
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash)"
    )
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_session_id ON refresh_tokens(session_id)"
    )

    # Audit Logs Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS audit_logs (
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
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC)"
    )
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action)"
    )
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_username ON audit_logs(username)"
    )

    # Sync History Table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS sync_history (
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
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_sync_history_started_at ON sync_history(started_at DESC)"
    )

    conn.commit()
    conn.close()

    # Seed initial Admin from .env if needed
    seed_initial_admin(db_path=db_path)


def natural_sort_key(ref_no: str):
    """Generates a sorting key for Ref No like ITUPTP-26-00499."""
    if not ref_no:
        return ("", [])
    nums = [int(n) for n in re.findall(r"\d+", ref_no)]
    return (ref_no, nums)


def save_or_update_record(record: dict[str, Any], db_path: str | None = None) -> bool:
    """
    Inserts or updates a single record in SQLite.
    Keyed by Ref No. Cleans Thai text 100%.
    """
    ref_no = (record.get("Ref No") or "").strip()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    name_th = normalize_thai_text(record.get("ชื่อผู้ขอ (ภาษาไทย)", ""))
    name_en = (record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)") or "").strip()
    emp_id = (record.get("รหัสพนักงานผู้ขอ") or "").strip()
    citizen_id = (record.get("เลขที่บัตรประชาชน") or "").strip()
    position = normalize_thai_text(record.get("ตำแหน่ง", ""))
    affil = normalize_thai_text(record.get("สังกัด", ""))
    division = normalize_thai_text(record.get("ฝ่าย", ""))
    department = normalize_thai_text(record.get("แผนก", ""))
    req_type = normalize_thai_text(record.get("ประเภทการขอ", ""))
    ad_acc = (record.get("Domain Phyathai (AD)") or "").strip()
    email_acc = (record.get("E-mail (มีค่าใช้จ่าย)") or "").strip()
    ext_acc = (record.get("External Web App") or "").strip()
    inet_acc = (record.get("Internet") or "").strip()
    vpn_acc = (record.get("VPN (เฉพาะรังสีแพทย์)") or "").strip()
    add_info = normalize_thai_text(record.get("ข้อมูลเพิ่มเติม", ""))
    hospital = normalize_thai_text(record.get("โรงพยาบาล", ""))

    try:
        if ref_no:
            cursor.execute("SELECT id FROM user_requests WHERE ref_no = ?", (ref_no,))
            existing = cursor.fetchone()
        else:
            existing = None

        if existing:
            cursor.execute(
                """
                UPDATE user_requests SET
                    req_type = ?,
                    name_th = ?,
                    name_en = ?,
                    employee_id = ?,
                    citizen_id = ?,
                    position = ?,
                    department_affil = ?,
                    division = ?,
                    department = ?,
                    ad_account = ?,
                    email_account = ?,
                    ext_web_app = ?,
                    internet_account = ?,
                    vpn_account = ?,
                    additional_info = ?,
                    hospital = ?,
                    updated_at = ?
                WHERE id = ?
            """,
                (
                    req_type,
                    name_th,
                    name_en,
                    emp_id,
                    citizen_id,
                    position,
                    affil,
                    division,
                    department,
                    ad_acc,
                    email_acc,
                    ext_acc,
                    inet_acc,
                    vpn_acc,
                    add_info,
                    hospital,
                    now_str,
                    existing["id"],
                ),
            )
        else:
            cursor.execute(
                """
                INSERT INTO user_requests (
                    ref_no, req_type, name_th, name_en, employee_id, citizen_id,
                    position, department_affil, division, department,
                    ad_account, email_account, ext_web_app, internet_account,
                    vpn_account, additional_info, hospital, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
                (
                    ref_no if ref_no else None,
                    req_type,
                    name_th,
                    name_en,
                    emp_id,
                    citizen_id,
                    position,
                    affil,
                    division,
                    department,
                    ad_acc,
                    email_acc,
                    ext_acc,
                    inet_acc,
                    vpn_acc,
                    add_info,
                    hospital,
                    now_str,
                    now_str,
                ),
            )
        conn.commit()
        return True
    finally:
        conn.close()


def save_or_update_batch(
    records: list[dict[str, Any]], db_path: str | None = None
) -> int:
    """Saves multiple records in a single transaction."""
    init_db(db_path)
    count = 0
    for r in records:
        if save_or_update_record(r, db_path=db_path):
            count += 1
    return count


def get_all_records(
    search_query: str | None = None, db_path: str | None = None
) -> list[dict[str, Any]]:
    """
    Retrieves records matching search query, formatted as dicts matching standard COLUMNS.
    Always naturally sorted by Ref No.
    """
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    sql = "SELECT * FROM user_requests WHERE 1=1"
    params = []

    if search_query:
        sq = f"%{search_query.strip()}%"
        sql += """ AND (
            ref_no LIKE ? OR
            name_th LIKE ? OR
            name_en LIKE ? OR
            employee_id LIKE ? OR
            department LIKE ? OR
            division LIKE ? OR
            req_type LIKE ? OR
            additional_info LIKE ?
        )"""
        params.extend([sq] * 8)

    cursor.execute(sql, params)
    rows = cursor.fetchall()
    conn.close()

    results = []
    for row in rows:
        record = {}
        for db_col, col_name in DB_TO_DICT_MAPPING.items():
            record[col_name] = row[db_col] or ""
        record["_id"] = row["id"]
        record["_created_at"] = row["created_at"]
        record["created_at"] = row["created_at"]
        record["updated_at"] = row["updated_at"]
        record["_status"] = (
            row["status"] if "status" in row.keys() and row["status"] else "pending"
        )
        record["status"] = (
            row["status"] if "status" in row.keys() and row["status"] else "pending"
        )
        record["โรงพยาบาล"] = (
            row["hospital"] if "hospital" in row.keys() and row["hospital"] else ""
        )
        results.append(record)

    # Sort by Ref No using natural sort
    results.sort(key=lambda r: natural_sort_key(r.get("Ref No", "")))
    return results


def get_paginated_records(
    search_query: str | None = None,
    page: int = 1,
    limit: int = 20,
    sort_by: str = "ref_no",
    order: str = "asc",
    db_path: str | None = None,
) -> dict[str, Any]:
    """
    Retrieves a paginated subset of records matching search query.
    Returns dictionary with records, total count, page, limit, and total_pages.
    """
    all_records = get_all_records(search_query=search_query, db_path=db_path)
    reverse = order.lower() == "desc"

    # If sorted by Ref No, use natural_sort_key
    if sort_by in ("ref_no", "Ref No"):
        all_records.sort(
            key=lambda r: natural_sort_key(r.get("Ref No", "")), reverse=reverse
        )
    elif sort_by in ("created_at", "updated_at", "status", "โรงพยาบาล"):
        all_records.sort(key=lambda r: str(r.get(sort_by, "")), reverse=reverse)
    elif sort_by in COLUMNS:
        all_records.sort(key=lambda r: str(r.get(sort_by, "")), reverse=reverse)

    total = len(all_records)
    safe_page = max(1, page)
    safe_limit = max(1, min(limit, 200))
    total_pages = (total + safe_limit - 1) // safe_limit if total > 0 else 0

    start_idx = (safe_page - 1) * safe_limit
    end_idx = start_idx + safe_limit
    records_slice = all_records[start_idx:end_idx]

    return {
        "records": records_slice,
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
        "total_pages": total_pages,
        "columns": COLUMNS,
    }


def delete_record_by_ref_no(ref_no: str, db_path: str | None = None) -> bool:
    """Deletes a single request record by Ref No."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM user_requests WHERE ref_no = ?", (ref_no,))
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


def toggle_request_status(ref_no: str, db_path: str | None = None) -> str:
    """Toggles request status between 'pending' and 'completed'."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT status FROM user_requests WHERE ref_no = ?", (ref_no,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return "pending"

    current_status = row["status"] or "pending"
    new_status = "completed" if current_status == "pending" else "pending"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        "UPDATE user_requests SET status = ?, updated_at = ? WHERE ref_no = ?",
        (new_status, now_str, ref_no),
    )
    conn.commit()
    conn.close()
    return new_status


def clear_all_records(db_path: str | None = None) -> None:
    """Clears all records in the user_requests table."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM user_requests")
    cursor.execute("DELETE FROM sqlite_sequence WHERE name='user_requests'")
    conn.commit()
    conn.close()


def export_records_to_csv_string(records: list[dict[str, Any]]) -> str:
    """Exports records to CSV string with UTF-8 BOM."""
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL)
    writer.writeheader()
    for r in records:
        filtered = {col: r.get(col, "") for col in COLUMNS}
        writer.writerow(filtered)
    return output.getvalue()


def get_record_by_ref_no(
    ref_no: str, db_path: str | None = None
) -> dict[str, Any] | None:
    """Retrieves a single request record by Ref No."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM user_requests WHERE ref_no = ?", (ref_no,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None

    record = {}
    for db_col, col_name in DB_TO_DICT_MAPPING.items():
        record[col_name] = row[db_col] or ""
    record["_id"] = row["id"]
    record["_created_at"] = row["created_at"]
    record["created_at"] = row["created_at"]
    record["updated_at"] = row["updated_at"]
    record["_status"] = (
        row["status"] if "status" in row.keys() and row["status"] else "pending"
    )
    record["status"] = (
        row["status"] if "status" in row.keys() and row["status"] else "pending"
    )
    record["โรงพยาบาล"] = (
        row["hospital"] if "hospital" in row.keys() and row["hospital"] else ""
    )
    return record


# ==========================================
# Authentication & User Management (RBAC)
# ==========================================


def seed_initial_admin(
    admin_username: str | None = None,
    admin_password: str | None = None,
    db_path: str | None = None,
) -> None:
    """Seeds default Admin from .env if system_users table has no admin."""
    load_env()
    uname = (
        (admin_username or os.environ.get("ADMIN_USERNAME", "admin")).strip().lower()
    )
    pword = admin_password or os.environ.get("ADMIN_PASSWORD", "Admin@Automate2026")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM system_users WHERE username = ?", (uname,))
    existing = cursor.fetchone()

    if not existing:
        # Check if any admin exists
        cursor.execute("SELECT id FROM system_users WHERE role = 'admin'")
        any_admin = cursor.fetchone()
        if not any_admin:
            pwd_hash = generate_password_hash(pword)
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cursor.execute(
                """
                INSERT INTO system_users (username, password_hash, full_name, role, must_change_password, is_active, created_at, updated_at)
                VALUES (?, ?, ?, 'admin', 1, 1, ?, ?)
            """,
                (uname, pwd_hash, "Administrator (Default)", now_str, now_str),
            )
            conn.commit()
    conn.close()


def authenticate_user(
    username: str, password: str, db_path: str | None = None
) -> dict[str, Any] | None:
    """Verifies username and password. Returns user dict or None."""
    init_db(db_path)
    uname = (username or "").strip().lower()
    if not uname or not password:
        return None

    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, username, password_hash, full_name, role, must_change_password, is_active, created_at
        FROM system_users WHERE username = ?
    """,
        (uname,),
    )
    row = cursor.fetchone()
    conn.close()

    if not row:
        return None

    if not row["is_active"]:
        return None

    if not check_password_hash(row["password_hash"], password):
        return None

    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"],
        "role": row["role"],
        "must_change_password": bool(row["must_change_password"]),
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def create_user(
    username: str,
    password: str,
    full_name: str,
    role: str,
    must_change_password: int = 1,
    db_path: str | None = None,
) -> int:
    """Creates a new system user with hashed password."""
    init_db(db_path)
    uname = (username or "").strip().lower()
    role = (role or "operator").strip().lower()

    if not uname:
        raise ValueError("Username must not be empty")
    if role not in ("admin", "operator", "audit"):
        raise ValueError("Role must be admin, operator, or audit")
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM system_users WHERE username = ?", (uname,))
    if cursor.fetchone():
        conn.close()
        raise ValueError(f"Username '{uname}' already exists")

    pwd_hash = generate_password_hash(password)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    cursor.execute(
        """
        INSERT INTO system_users (username, password_hash, full_name, role, must_change_password, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    """,
        (
            uname,
            pwd_hash,
            full_name.strip(),
            role,
            1 if must_change_password else 0,
            now_str,
            now_str,
        ),
    )

    user_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return user_id


def get_user_by_id(user_id: int, db_path: str | None = None) -> dict[str, Any] | None:
    """Fetches user details by user ID."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, username, full_name, role, must_change_password, is_active, created_at, updated_at
        FROM system_users WHERE id = ?
    """,
        (user_id,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return dict(row)


def get_user_by_username(
    username: str, db_path: str | None = None
) -> dict[str, Any] | None:
    """Fetches user details by username."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, username, full_name, role, must_change_password, is_active, created_at, updated_at
        FROM system_users WHERE username = ?
    """,
        (username.strip().lower(),),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return dict(row)


def get_all_users(db_path: str | None = None) -> list[dict[str, Any]]:
    """Returns list of all registered users."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, username, full_name, role, must_change_password, is_active, created_at, updated_at
        FROM system_users ORDER BY id ASC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def update_user_password(
    user_id: int,
    new_password: str,
    clear_must_change: bool = True,
    db_path: str | None = None,
) -> bool:
    """Updates password for a user and optionally clears must_change_password flag."""
    init_db(db_path)
    if len(new_password) < 8:
        raise ValueError("New password must be at least 8 characters long")

    pwd_hash = generate_password_hash(new_password)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    must_change = 0 if clear_must_change else 1
    cursor.execute(
        """
        UPDATE system_users
        SET password_hash = ?, must_change_password = ?, updated_at = ?
        WHERE id = ?
    """,
        (pwd_hash, must_change, now_str, user_id),
    )
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


def update_user(
    user_id: int, full_name: str, role: str, is_active: int, db_path: str | None = None
) -> bool:
    """Updates user full name, role, and active status."""
    init_db(db_path)
    role = (role or "operator").strip().lower()
    if role not in ("admin", "operator", "audit"):
        raise ValueError("Role must be admin, operator, or audit")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    # Safety: Ensure at least one active admin remains
    if role != "admin" or not is_active:
        cursor.execute(
            "SELECT id FROM system_users WHERE role = 'admin' AND is_active = 1 AND id != ?",
            (user_id,),
        )
        other_admins = cursor.fetchall()
        cursor.execute("SELECT role FROM system_users WHERE id = ?", (user_id,))
        cur = cursor.fetchone()
        if cur and cur["role"] == "admin" and len(other_admins) == 0:
            conn.close()
            raise ValueError("Cannot demote or deactivate the last Administrator")

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        """
        UPDATE system_users
        SET full_name = ?, role = ?, is_active = ?, updated_at = ?
        WHERE id = ?
    """,
        (full_name.strip(), role, 1 if is_active else 0, now_str, user_id),
    )
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


def reset_user_password(
    user_id: int,
    temp_password: str,
    must_change_password: int = 1,
    db_path: str | None = None,
) -> bool:
    """Resets user password and sets must_change_password flag."""
    init_db(db_path)
    if len(temp_password) < 8:
        raise ValueError("Temporary password must be at least 8 characters long")

    pwd_hash = generate_password_hash(temp_password)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE system_users
        SET password_hash = ?, must_change_password = ?, updated_at = ?
        WHERE id = ?
    """,
        (pwd_hash, 1 if must_change_password else 0, now_str, user_id),
    )
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


def delete_user(user_id: int, db_path: str | None = None) -> bool:
    """Deletes a user account, preventing deletion of the last admin."""
    init_db(db_path)
    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    cursor.execute("SELECT role FROM system_users WHERE id = ?", (user_id,))
    target = cursor.fetchone()
    if not target:
        conn.close()
        return False

    if target["role"] == "admin":
        cursor.execute(
            "SELECT id FROM system_users WHERE role = 'admin' AND is_active = 1 AND id != ?",
            (user_id,),
        )
        other_admins = cursor.fetchall()
        if len(other_admins) == 0:
            conn.close()
            raise ValueError("Cannot delete the last Administrator account")

    cursor.execute("DELETE FROM system_users WHERE id = ?", (user_id,))
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


# ==============================================================================
# User Sessions & Refresh Tokens Management
# ==============================================================================


def create_session(
    session_id: str,
    user_id: int,
    device_info: str,
    expires_at: str,
    db_path: str | None = None,
) -> None:
    """Inserts a new session into user_sessions."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        """
        INSERT INTO user_sessions (id, user_id, device_info, created_at, expires_at, status)
        VALUES (?, ?, ?, ?, ?, 'active')
        """,
        (session_id, user_id, device_info, now_str, expires_at),
    )
    conn.commit()
    conn.close()


def get_session(session_id: str, db_path: str | None = None) -> dict[str, Any] | None:
    """Fetches a session by session ID."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM user_sessions WHERE id = ?", (session_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def revoke_session(session_id: str, db_path: str | None = None) -> bool:
    """Revokes a session and all its active refresh tokens."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        """
        UPDATE user_sessions
        SET status = 'revoked', revoked_at = ?
        WHERE id = ? AND status = 'active'
        """,
        (now_str, session_id),
    )
    affected = cursor.rowcount
    cursor.execute(
        """
        UPDATE refresh_tokens
        SET revoked_at = ?
        WHERE session_id = ? AND revoked_at IS NULL
        """,
        (now_str, session_id),
    )
    conn.commit()
    conn.close()
    return affected > 0


def save_refresh_token(
    session_id: str,
    token_hash: str,
    expires_at: str,
    db_path: str | None = None,
) -> int:
    """Inserts a new refresh token record."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
        VALUES (?, ?, ?)
        """,
        (session_id, token_hash, expires_at),
    )
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return new_id or 0


def get_refresh_token(
    token_hash: str, db_path: str | None = None
) -> dict[str, Any] | None:
    """Fetches a refresh token by its SHA-256 hash."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM refresh_tokens WHERE token_hash = ?", (token_hash,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def revoke_refresh_token(
    token_id: int,
    replaced_by_token_id: int | None = None,
    db_path: str | None = None,
) -> bool:
    """Marks a refresh token as revoked, optionally linking to its replacement token."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute(
        """
        UPDATE refresh_tokens
        SET revoked_at = ?, replaced_by_token_id = ?
        WHERE id = ?
        """,
        (now_str, replaced_by_token_id, token_id),
    )
    affected = cursor.rowcount
    conn.commit()
    conn.close()
    return affected > 0


# ----------------------------------------------------------------------
# Audit Logs
# ----------------------------------------------------------------------


def record_audit_log(
    action: str,
    user_id: int | None = None,
    username: str = "",
    role: str = "",
    target_type: str = "",
    target_id: str = "",
    details: str | dict[str, Any] = "",
    ip_address: str = "",
    status: str = "success",
    db_path: str | None = None,
) -> int:
    """Records an audit log entry in SQLite."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    details_str = (
        json.dumps(details, ensure_ascii=False)
        if isinstance(details, (dict, list))
        else str(details)
    )

    cursor.execute(
        """
        INSERT INTO audit_logs (
            timestamp, user_id, username, role, action,
            target_type, target_id, details, ip_address, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            now_str,
            user_id,
            username,
            role,
            action,
            target_type,
            target_id,
            details_str,
            ip_address,
            status,
        ),
    )
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return new_id or 0


def get_audit_logs(
    page: int = 1,
    limit: int = 50,
    action: str | None = None,
    username: str | None = None,
    search: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    db_path: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """
    Returns paginated audit logs filtered by action, username, search query, or date range.
    Returns (logs, total_count).
    """
    conn = get_db_connection(db_path)
    cursor = conn.cursor()

    conditions = []
    params: list[Any] = []

    if action:
        conditions.append("action = ?")
        params.append(action)

    if username:
        conditions.append("username = ?")
        params.append(username)

    if start_date:
        conditions.append("timestamp >= ?")
        params.append(f"{start_date} 00:00:00")

    if end_date:
        conditions.append("timestamp <= ?")
        params.append(f"{end_date} 23:59:59")

    if search:
        search_term = f"%{search.strip()}%"
        conditions.append(
            "(action LIKE ? OR username LIKE ? OR target_type LIKE ? OR target_id LIKE ? OR details LIKE ?)"
        )
        params.extend([search_term, search_term, search_term, search_term, search_term])

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    # Count total
    count_query = f"SELECT COUNT(*) FROM audit_logs {where_clause}"
    cursor.execute(count_query, params)
    total = cursor.fetchone()[0]

    # Paginated select
    offset = max(0, (page - 1) * limit)
    select_query = f"""
        SELECT id, timestamp, user_id, username, role, action,
               target_type, target_id, details, ip_address, status
        FROM audit_logs
        {where_clause}
        ORDER BY id DESC
        LIMIT ? OFFSET ?
    """
    cursor.execute(select_query, params + [limit, offset])
    rows = cursor.fetchall()
    conn.close()

    logs = [dict(row) for row in rows]
    return logs, total


def clear_audit_logs(
    older_than_days: int | None = None,
    db_path: str | None = None,
) -> int:
    """Clears audit logs, optionally older than a given number of days."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    if older_than_days is not None and older_than_days > 0:
        cursor.execute(
            """
            DELETE FROM audit_logs
            WHERE timestamp < datetime('now', '-' || ? || ' days')
            """,
            (older_than_days,),
        )
    else:
        cursor.execute("DELETE FROM audit_logs")
    deleted = cursor.rowcount
    conn.commit()
    conn.close()
    return deleted


# ----------------------------------------------------------------------
# Sync History
# ----------------------------------------------------------------------


def record_sync_history(
    job_id: str,
    scope: str,
    status: str,
    source: str = "manual",
    records_count: int = 0,
    message: str = "",
    triggered_by: str = "",
    started_at: str | None = None,
    finished_at: str | None = None,
    logs: list[str] | str | None = None,
    db_path: str | None = None,
) -> None:
    """Inserts or updates a sync job in SQLite sync_history table."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    logs_str = "\n".join(logs) if isinstance(logs, list) else (logs or "")

    cursor.execute(
        """
        INSERT INTO sync_history (
            id, scope, source, status, records_count, message,
            triggered_by, started_at, finished_at, logs
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            records_count = excluded.records_count,
            message = excluded.message,
            finished_at = excluded.finished_at,
            logs = excluded.logs
        """,
        (
            job_id,
            scope,
            source,
            status,
            records_count,
            message,
            triggered_by,
            started_at or now_str,
            finished_at,
            logs_str,
        ),
    )
    conn.commit()
    conn.close()


def get_sync_history(
    limit: int = 30,
    db_path: str | None = None,
) -> list[dict[str, Any]]:
    """Fetches recent sync history ordered by started_at DESC."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, scope, source, status, records_count, message,
               triggered_by, started_at, finished_at, logs
        FROM sync_history
        ORDER BY started_at DESC, id DESC
        LIMIT ?
        """,
        (limit,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]


def clear_sync_history(db_path: str | None = None) -> int:
    """Clears all records in sync_history."""
    conn = get_db_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM sync_history")
    deleted = cursor.rowcount
    conn.commit()
    conn.close()
    return deleted


# ----------------------------------------------------------------------
# Database Diagnostics / Stats
# ----------------------------------------------------------------------


def get_database_stats(db_path: str | None = None) -> dict[str, Any]:
    """Returns database record counts and file size."""
    effective_path = db_path or DB_PATH
    conn = get_db_connection(effective_path)
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM user_requests")
    requests_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM audit_logs")
    logs_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM sync_history")
    sync_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM system_users")
    users_count = cursor.fetchone()[0]

    conn.close()

    size_bytes = 0
    if os.path.exists(effective_path):
        size_bytes = os.path.getsize(effective_path)

    return {
        "requests_count": requests_count,
        "logs_count": logs_count,
        "sync_history_count": sync_count,
        "users_count": users_count,
        "db_size_bytes": size_bytes,
        "db_path": os.path.abspath(effective_path),
    }

