"""
Database Seeding Script for Automate.
Initializes PostgreSQL database schema, seeds default RBAC users, and optionally creates sample mock data.

Usage:
  python -m app.seed [--db DSN] [--sample-data] [--reset] [-y] [--admin-only]
"""

import argparse
import sys
from typing import Any

from .config import DATABASE_URL
from .database import (
    _mask_dsn,
    create_user,
    get_db_connection,
    get_user_by_username,
    init_db,
    save_or_update_record,
)

DEFAULT_USERS = [
    {
        "username": "operator",
        "password": "Operator@Automate2026",
        "full_name": "Operations Staff (Operator)",
        "role": "operator",
        "must_change_password": 0,
    },
    {
        "username": "audit",
        "password": "Audit@Automate2026",
        "full_name": "Audit Staff (Auditor)",
        "role": "audit",
        "must_change_password": 0,
    },
]

SAMPLE_REQUESTS: list[dict[str, Any]] = [
    {
        "Ref No": "ITUPTP-26-00101",
        "ประเภทการขอ": "ขอ Username",
        "ชื่อผู้ขอ (ภาษาไทย)": "นาย สมชาย มั่งมี",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Mr. Somchai Mungmee",
        "รหัสพนักงานผู้ขอ": "EMP-04101",
        "เลขที่บัตรประชาชน": "1100501234567",
        "ตำแหน่ง": "นายแพทย์ชำนาญการ",
        "สังกัด": "ฝ่ายการแพทย์",
        "ฝ่าย": "อายุรกรรม",
        "แผนก": "ผู้ป่วยนอก (OPD)",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "Y",
        "External Web App": "Y",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "",
        "ข้อมูลเพิ่มเติม": "ขอสิทธิ์เข้าใช้งานระบบ HIS สำหรับตรวจรักษาผู้ป่วยนอก",
        "โรงพยาบาล": "รพ. พญาไท 1",
        "status": "completed",
        "account": {
            "username": "somchai.m",
            "domain": "phyathai.local",
            "status": "active",
            "created_by": "operator",
        },
    },
    {
        "Ref No": "ITUPTP-26-00102",
        "ประเภทการขอ": "ขอ Username",
        "ชื่อผู้ขอ (ภาษาไทย)": "นางสาว สุดา สุขเกษม",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Ms. Suda Sukkasem",
        "รหัสพนักงานผู้ขอ": "EMP-04102",
        "เลขที่บัตรประชาชน": "1100609876543",
        "ตำแหน่ง": "พยาบาลวิชาชีพ",
        "สังกัด": "ฝ่ายการพยาบาล",
        "ฝ่าย": "ศัลยกรรม",
        "แผนก": "หอผู้ป่วยใน (IPD 5)",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "",
        "External Web App": "Y",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "",
        "ข้อมูลเพิ่มเติม": "ขอสิทธิ์บันทึกประวัติการพยาบาลระบบ Nursing Notes",
        "โรงพยาบาล": "รพ. พญาไท 2",
        "status": "completed",
        "account": {
            "username": "suda.s",
            "domain": "phyathai.local",
            "status": "active",
            "created_by": "operator",
        },
    },
    {
        "Ref No": "ITUPTP-26-00103",
        "ประเภทการขอ": "ขอ Username",
        "ชื่อผู้ขอ (ภาษาไทย)": "นาย วิชัย ชัยชนะ",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Mr. Wichai Chaichana",
        "รหัสพนักงานผู้ขอ": "EMP-04103",
        "เลขที่บัตรประชาชน": "1100705544332",
        "ตำแหน่ง": "เภสัชกร",
        "สังกัด": "ฝ่ายสนับสนุนทางการแพทย์",
        "ฝ่าย": "เภสัชกรรม",
        "แผนก": "ห้องยาผู้ป่วยนอก",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "Y",
        "External Web App": "Y",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "",
        "ข้อมูลเพิ่มเติม": "ขอสิทธิ์จัดจ่ายยาและตรวจสอบการแพ้ยาในระบบ HIS",
        "โรงพยาบาล": "รพ. พญาไท พหลโยธิน",
        "status": "pending",
        "account": None,
    },
    {
        "Ref No": "ITUPTP-26-00104",
        "ประเภทการขอ": "ขอ Reset Password",
        "ชื่อผู้ขอ (ภาษาไทย)": "นาง กานต์ดา จันทร์เพ็ญ",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Mrs. Kanda Chanphen",
        "รหัสพนักงานผู้ขอ": "EMP-04104",
        "เลขที่บัตรประชาชน": "1100803322114",
        "ตำแหน่ง": "นักรังสีการแพทย์",
        "สังกัด": "ฝ่ายสนับสนุนทางการแพทย์",
        "ฝ่าย": "รังสีวิทยา",
        "แผนก": "เอกซเรย์คอมพิวเตอร์ (CT/MRI)",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "",
        "External Web App": "",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "Y",
        "ข้อมูลเพิ่มเติม": "ลืมรหัสผ่าน AD และขอเปิดสิทธิ์ใช้งานระบบ PACS จากระยะไกล",
        "โรงพยาบาล": "รพ. เปาโล เกษตร",
        "status": "completed",
        "account": {
            "username": "kanda.c",
            "domain": "paolo.local",
            "status": "active",
            "created_by": "operator",
        },
    },
    {
        "Ref No": "ITUPTP-26-00105",
        "ประเภทการขอ": "ขอ Username",
        "ชื่อผู้ขอ (ภาษาไทย)": "นาย ปิยะวัฒน์ รักไทย",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Mr. Piyawat Rakthai",
        "รหัสพนักงานผู้ขอ": "EMP-04105",
        "เลขที่บัตรประชาชน": "1100908877665",
        "ตำแหน่ง": "เจ้าหน้าที่เวชสถิติ",
        "สังกัด": "ฝ่ายสารสนเทศโรงพยาบาล",
        "ฝ่าย": "เวชระเบียน",
        "แผนก": "สถิติและรหัสโรค (ICD-10)",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "",
        "External Web App": "Y",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "",
        "ข้อมูลเพิ่มเติม": "พนักงานใหม่ ขอสิทธิ์เข้าสืบค้นข้อมูลเวชระเบียนเพื่อสรุปรายงาน",
        "โรงพยาบาล": "รพ. พญาไท 3",
        "status": "pending",
        "account": None,
    },
    {
        "Ref No": "ITUPTP-26-00106",
        "ประเภทการขอ": "ขอ Reset Password",
        "ชื่อผู้ขอ (ภาษาไทย)": "นาย ณภัทร สิริวัฒน์",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Mr. Naphat Siriwat",
        "รหัสพนักงานผู้ขอ": "EMP-04106",
        "เลขที่บัตรประชาชน": "1101004455667",
        "ตำแหน่ง": "เจ้าหน้าที่การเงิน",
        "สังกัด": "ฝ่ายการเงินและบัญชี",
        "ฝ่าย": "การเงินผู้ป่วยนอก",
        "แผนก": "การเงินและคิดเงิน",
        "Domain Phyathai (AD)": "Y",
        "E-mail (มีค่าใช้จ่าย)": "",
        "External Web App": "Y",
        "Internet": "Y",
        "VPN (เฉพาะรังสีแพทย์)": "",
        "ข้อมูลเพิ่มเติม": "รหัสผ่านหมดอายุ ขอปลดล็อกบัญชีและตั้งรหัสผ่านชั่วคราว",
        "โรงพยาบาล": "รพ. พญาไท นวมินทร์",
        "status": "pending",
        "account": None,
    },
]


def reset_database(dsn: str | None = None) -> None:
    """Drops all tables and re-initializes an empty schema."""
    target_dsn = dsn or DATABASE_URL
    conn = get_db_connection(target_dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("DROP TABLE IF EXISTS auto_sync_settings CASCADE")
        cursor.execute("DROP TABLE IF EXISTS request_status_history CASCADE")
        cursor.execute("DROP TABLE IF EXISTS request_audit_trails CASCADE")
        cursor.execute("DROP TABLE IF EXISTS request_assignees CASCADE")
        cursor.execute("DROP TABLE IF EXISTS request_hospitals CASCADE")
        cursor.execute("DROP TABLE IF EXISTS request_accounts CASCADE")
        cursor.execute("DROP TABLE IF EXISTS user_hospitals CASCADE")
        cursor.execute("DROP TABLE IF EXISTS refresh_tokens CASCADE")
        cursor.execute("DROP TABLE IF EXISTS user_sessions CASCADE")
        cursor.execute("DROP TABLE IF EXISTS audit_logs CASCADE")
        cursor.execute("DROP TABLE IF EXISTS sync_history CASCADE")
        cursor.execute("DROP TABLE IF EXISTS user_requests CASCADE")
        cursor.execute("DROP TABLE IF EXISTS system_users CASCADE")
        cursor.execute("DROP TABLE IF EXISTS hospitals CASCADE")
        cursor.execute("DROP TABLE IF EXISTS account_types CASCADE")
        conn.commit()
    finally:
        conn.close()


def seed_default_users(dsn: str | None = None, quiet: bool = False) -> dict[str, int]:
    """
    Seeds default system users (operator and audit).
    Admin is seeded automatically by database.init_db().
    Returns dict with counts of created and skipped users.
    """
    created = 0
    skipped = 0

    for u in DEFAULT_USERS:
        existing = get_user_by_username(u["username"], dsn=dsn)
        if existing:
            skipped += 1
            if not quiet:
                print(f"  - User '{u['username']}' already exists (skipped).")
        else:
            create_user(
                username=u["username"],
                password=u["password"],
                full_name=u["full_name"],
                role=u["role"],
                must_change_password=u["must_change_password"],
                dsn=dsn,
            )
            created += 1
            if not quiet:
                print(f"  + Created user '{u['username']}' with role '{u['role']}'.")

    return {"created": created, "skipped": skipped}


def seed_sample_requests(dsn: str | None = None, quiet: bool = False) -> dict[str, int]:
    """
    Seeds sample hospital requests and associated credentials accounts.
    Returns counts of saved requests and accounts.
    """
    requests_count = 0
    accounts_count = 0

    for item in SAMPLE_REQUESTS:
        save_or_update_record(item, dsn=dsn)
        requests_count += 1

    # Update status in a separate transaction after all records are saved
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        for item in SAMPLE_REQUESTS:
            status = item.get("status")
            if status and status != "pending":
                cursor.execute(
                    "UPDATE user_requests SET status = %s WHERE ref_no = %s",
                    (status, item["Ref No"]),
                )
        conn.commit()
    finally:
        conn.close()

    if not quiet:
        print(f"  + Seeded {requests_count} sample user request(s).")
        print(f"  + Seeded {accounts_count} linked credential account(s).")

    return {"requests": requests_count, "accounts": accounts_count}


def seed_database(
    dsn: str | None = None,
    reset: bool = False,
    sample_data: bool = False,
    admin_only: bool = False,
    quiet: bool = False,
) -> dict[str, Any]:
    """
    Main orchestration function to initialize schema and seed data.
    """
    target_dsn = dsn or DATABASE_URL

    if not quiet:
        print(f"[SEED] Target PostgreSQL database: {_mask_dsn(target_dsn)}")

    if reset:
        if not quiet:
            print("[SEED] Resetting existing tables...")
        reset_database(target_dsn)

    # Initialize schema and default admin
    if not quiet:
        print("[SEED] Initializing schema and admin account...")
    init_db(target_dsn)

    results = {
        "db_dsn": _mask_dsn(target_dsn),
        "reset": reset,
        "users": {"created": 0, "skipped": 0},
        "samples": {"requests": 0, "accounts": 0},
    }

    # Seed operator and audit if not admin-only
    if not admin_only:
        if not quiet:
            print("[SEED] Seeding default RBAC users...")
        results["users"] = seed_default_users(target_dsn, quiet=quiet)

    # Seed sample requests if requested
    if sample_data:
        if not quiet:
            print("[SEED] Seeding sample request forms and accounts...")
        results["samples"] = seed_sample_requests(target_dsn, quiet=quiet)

    if not quiet:
        print("[SEED] Database seeding completed successfully!")

    return results


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Initialize and seed the PostgreSQL database for Automate."
    )
    parser.add_argument(
        "--db",
        default=None,
        help="Custom PostgreSQL connection DSN (default: DATABASE_URL)",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Drop all existing tables and re-initialize schema from scratch",
    )
    parser.add_argument(
        "-y",
        "--yes",
        action="store_true",
        help="Confirm reset without interactive prompt",
    )
    parser.add_argument(
        "--sample-data",
        action="store_true",
        help="Seed realistic Thai hospital request forms and accounts",
    )
    parser.add_argument(
        "--admin-only",
        action="store_true",
        help="Seed only schema and the default admin user",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress informational output",
    )

    args = parser.parse_args()

    target_db = args.db or DATABASE_URL

    if args.reset and not args.yes:
        prompt = input(
            f"Are you sure you want to completely RESET '{_mask_dsn(target_db)}'? [y/N]: "
        )
        if prompt.strip().lower() not in ("y", "yes"):
            print("[ABORTED] Database reset cancelled by user.")
            sys.exit(0)

    try:
        seed_database(
            dsn=args.db,
            reset=args.reset,
            sample_data=args.sample_data,
            admin_only=args.admin_only,
            quiet=args.quiet,
        )
    except Exception as e:
        print(f"[ERROR] Failed to seed database: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
