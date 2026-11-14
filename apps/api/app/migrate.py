"""
Live SQLite-to-PostgreSQL Migration Engine.

Reads all tables from a legacy SQLite database (data/automate.db) in read-only mode,
upserts records into PostgreSQL in foreign-key dependency order, resynchronizes SERIAL
sequences, verifies row counts, and optionally writes a `.migrated` receipt marker.

Usage:
  python -m app.migrate [--sqlite-path PATH] [--postgres-url DSN] [--dry-run] [--archive] [--quiet]
"""

import argparse
import json
import os
import sqlite3
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .config import DATABASE_URL, LEGACY_SQLITE_PATH
from .database import _mask_dsn, get_db_connection, init_db

MIGRATION_TABLES = (
    "system_users",
    "user_requests",
    "user_sessions",
    "refresh_tokens",
    "audit_logs",
    "sync_history",
)

SERIAL_TABLES = (
    "system_users",
    "user_requests",
    "refresh_tokens",
    "audit_logs",
)


def _row_get(row: sqlite3.Row, key: str, default: Any = None) -> Any:
    if key not in row.keys():
        return default
    val = row[key]
    return default if val is None else val


def _table_exists(src_cursor: sqlite3.Cursor, table_name: str) -> bool:
    src_cursor.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
        (table_name,),
    )
    return src_cursor.fetchone() is not None


def _migrate_system_users(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
) -> tuple[int, int, dict[int, int]]:
    """Migrates system_users by username and returns (source_count, migrated_count, id_map)."""
    src_cursor.execute("SELECT * FROM system_users ORDER BY id ASC")
    rows = src_cursor.fetchall()
    user_id_map: dict[int, int] = {}
    migrated = 0

    for row in rows:
        old_id = int(row["id"])
        username = (_row_get(row, "username", "") or "").strip().lower()
        if not username:
            continue

        pg_cursor.execute(
            """
            INSERT INTO system_users (
                username, password_hash, full_name, role,
                must_change_password, is_active, created_at, updated_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (username) DO UPDATE SET
                password_hash = EXCLUDED.password_hash,
                full_name = EXCLUDED.full_name,
                role = EXCLUDED.role,
                must_change_password = EXCLUDED.must_change_password,
                is_active = EXCLUDED.is_active,
                updated_at = EXCLUDED.updated_at
            RETURNING id
            """,
            (
                username,
                _row_get(row, "password_hash", ""),
                _row_get(row, "full_name", ""),
                _row_get(row, "role", "operator"),
                int(_row_get(row, "must_change_password", 1)),
                int(_row_get(row, "is_active", 1)),
                _row_get(row, "created_at"),
                _row_get(row, "updated_at"),
            ),
        )
        res = pg_cursor.fetchone()
        if res:
            user_id_map[old_id] = int(res["id"])
        migrated += 1

    return len(rows), migrated, user_id_map


def _migrate_user_requests(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
) -> tuple[int, int]:
    """Migrates user_requests idempotently keyed by ref_no."""
    src_cursor.execute("SELECT * FROM user_requests ORDER BY id ASC")
    rows = src_cursor.fetchall()
    migrated = 0

    for row in rows:
        raw_ref = _row_get(row, "ref_no")
        ref_no = raw_ref.strip() if isinstance(raw_ref, str) else raw_ref
        if ref_no == "":
            ref_no = None

        values = (
            ref_no,
            _row_get(row, "req_type", ""),
            _row_get(row, "name_th", ""),
            _row_get(row, "name_en", ""),
            _row_get(row, "employee_id", ""),
            _row_get(row, "citizen_id", ""),
            _row_get(row, "position", ""),
            _row_get(row, "department_affil", ""),
            _row_get(row, "division", ""),
            _row_get(row, "department", ""),
            _row_get(row, "ad_account", ""),
            _row_get(row, "email_account", ""),
            _row_get(row, "ext_web_app", ""),
            _row_get(row, "internet_account", ""),
            _row_get(row, "vpn_account", ""),
            _row_get(row, "additional_info", ""),
            _row_get(row, "hospital", ""),
            _row_get(row, "status", "pending"),
            _row_get(row, "created_at"),
            _row_get(row, "updated_at"),
        )

        if ref_no is not None:
            pg_cursor.execute(
                """
                INSERT INTO user_requests (
                    ref_no, req_type, name_th, name_en, employee_id, citizen_id,
                    position, department_affil, division, department,
                    ad_account, email_account, ext_web_app, internet_account,
                    vpn_account, additional_info, hospital, status,
                    created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (ref_no) DO UPDATE SET
                    req_type = EXCLUDED.req_type,
                    name_th = EXCLUDED.name_th,
                    name_en = EXCLUDED.name_en,
                    employee_id = EXCLUDED.employee_id,
                    citizen_id = EXCLUDED.citizen_id,
                    position = EXCLUDED.position,
                    department_affil = EXCLUDED.department_affil,
                    division = EXCLUDED.division,
                    department = EXCLUDED.department,
                    ad_account = EXCLUDED.ad_account,
                    email_account = EXCLUDED.email_account,
                    ext_web_app = EXCLUDED.ext_web_app,
                    internet_account = EXCLUDED.internet_account,
                    vpn_account = EXCLUDED.vpn_account,
                    additional_info = EXCLUDED.additional_info,
                    hospital = EXCLUDED.hospital,
                    status = EXCLUDED.status,
                    updated_at = EXCLUDED.updated_at
                """,
                values,
            )
        else:
            pg_cursor.execute(
                """
                SELECT id FROM user_requests
                WHERE ref_no IS NULL AND name_th = %s AND employee_id = %s AND created_at = %s
                """,
                (values[2], values[4], values[18]),
            )
            if not pg_cursor.fetchone():
                pg_cursor.execute(
                    """
                    INSERT INTO user_requests (
                        ref_no, req_type, name_th, name_en, employee_id, citizen_id,
                        position, department_affil, division, department,
                        ad_account, email_account, ext_web_app, internet_account,
                        vpn_account, additional_info, hospital, status,
                        created_at, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    values,
                )
        migrated += 1

    return len(rows), migrated


def _migrate_user_sessions(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
    user_id_map: dict[int, int],
) -> tuple[int, int, int]:
    """Migrates user_sessions, remapping user_id and skipping orphaned rows."""
    src_cursor.execute("SELECT * FROM user_sessions ORDER BY created_at ASC")
    rows = src_cursor.fetchall()

    pg_cursor.execute("SELECT id FROM system_users")
    valid_user_ids = {int(r["id"]) for r in pg_cursor.fetchall()}

    migrated = 0
    skipped = 0

    for row in rows:
        old_uid = int(row["user_id"])
        target_uid = user_id_map.get(old_uid, old_uid)
        if target_uid not in valid_user_ids:
            skipped += 1
            continue

        pg_cursor.execute(
            """
            INSERT INTO user_sessions (
                id, user_id, device_info, created_at, expires_at, revoked_at, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                device_info = EXCLUDED.device_info,
                expires_at = EXCLUDED.expires_at,
                revoked_at = EXCLUDED.revoked_at,
                status = EXCLUDED.status
            """,
            (
                row["id"],
                target_uid,
                _row_get(row, "device_info", ""),
                _row_get(row, "created_at"),
                _row_get(row, "expires_at"),
                _row_get(row, "revoked_at"),
                _row_get(row, "status", "active"),
            ),
        )
        migrated += 1

    return len(rows), migrated, skipped


def _migrate_refresh_tokens(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
) -> tuple[int, int, int]:
    """Migrates refresh_tokens in two passes to preserve replaced_by_token_id links."""
    src_cursor.execute("SELECT * FROM refresh_tokens ORDER BY id ASC")
    rows = src_cursor.fetchall()

    pg_cursor.execute("SELECT id FROM user_sessions")
    valid_session_ids = {r["id"] for r in pg_cursor.fetchall()}

    token_id_map: dict[int, int] = {}
    migrated = 0
    skipped = 0

    # Pass 1: Insert or update tokens without self-referential link
    for row in rows:
        session_id = row["session_id"]
        if session_id not in valid_session_ids:
            skipped += 1
            continue

        old_id = int(row["id"])
        pg_cursor.execute(
            """
            INSERT INTO refresh_tokens (
                session_id, token_hash, expires_at, revoked_at, replaced_by_token_id
            )
            VALUES (%s, %s, %s, %s, NULL)
            ON CONFLICT (token_hash) DO UPDATE SET
                session_id = EXCLUDED.session_id,
                expires_at = EXCLUDED.expires_at,
                revoked_at = EXCLUDED.revoked_at
            RETURNING id
            """,
            (
                session_id,
                row["token_hash"],
                _row_get(row, "expires_at"),
                _row_get(row, "revoked_at"),
            ),
        )
        res = pg_cursor.fetchone()
        if res:
            token_id_map[old_id] = int(res["id"])
        migrated += 1

    # Pass 2: Restore replaced_by_token_id links
    for row in rows:
        old_replaced = _row_get(row, "replaced_by_token_id")
        if old_replaced is None:
            continue
        old_id = int(row["id"])
        new_id = token_id_map.get(old_id)
        new_replaced = token_id_map.get(int(old_replaced))
        if new_id and new_replaced:
            pg_cursor.execute(
                "UPDATE refresh_tokens SET replaced_by_token_id = %s WHERE id = %s",
                (new_replaced, new_id),
            )

    return len(rows), migrated, skipped


def _migrate_audit_logs(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
    user_id_map: dict[int, int],
) -> tuple[int, int]:
    """Migrates audit_logs preserving original IDs."""
    src_cursor.execute("SELECT * FROM audit_logs ORDER BY id ASC")
    rows = src_cursor.fetchall()
    migrated = 0

    for row in rows:
        raw_uid = _row_get(row, "user_id")
        mapped_uid = (
            user_id_map.get(int(raw_uid), int(raw_uid)) if raw_uid is not None else None
        )
        pg_cursor.execute(
            """
            INSERT INTO audit_logs (
                id, timestamp, user_id, username, role, action,
                target_type, target_id, details, ip_address, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO NOTHING
            """,
            (
                int(row["id"]),
                _row_get(row, "timestamp"),
                mapped_uid,
                _row_get(row, "username", ""),
                _row_get(row, "role", ""),
                _row_get(row, "action", ""),
                _row_get(row, "target_type", ""),
                _row_get(row, "target_id", ""),
                _row_get(row, "details", ""),
                _row_get(row, "ip_address", ""),
                _row_get(row, "status", "success"),
            ),
        )
        migrated += 1

    return len(rows), migrated


def _migrate_sync_history(
    src_cursor: sqlite3.Cursor,
    pg_cursor: Any,
) -> tuple[int, int]:
    """Migrates sync_history keyed by id."""
    src_cursor.execute("SELECT * FROM sync_history ORDER BY started_at ASC")
    rows = src_cursor.fetchall()
    migrated = 0

    for row in rows:
        pg_cursor.execute(
            """
            INSERT INTO sync_history (
                id, scope, source, status, records_count, message,
                triggered_by, started_at, finished_at, logs
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                scope = EXCLUDED.scope,
                source = EXCLUDED.source,
                status = EXCLUDED.status,
                records_count = EXCLUDED.records_count,
                message = EXCLUDED.message,
                triggered_by = EXCLUDED.triggered_by,
                finished_at = EXCLUDED.finished_at,
                logs = EXCLUDED.logs
            """,
            (
                row["id"],
                _row_get(row, "scope", "all"),
                _row_get(row, "source", "manual"),
                _row_get(row, "status", "completed"),
                int(_row_get(row, "records_count", 0)),
                _row_get(row, "message", ""),
                _row_get(row, "triggered_by", ""),
                _row_get(row, "started_at"),
                _row_get(row, "finished_at"),
                _row_get(row, "logs", ""),
            ),
        )
        migrated += 1

    return len(rows), migrated


def _sync_sequences(pg_cursor: Any) -> None:
    """Resynchronizes PostgreSQL SERIAL sequences to MAX(id) on all serial tables."""
    for table in SERIAL_TABLES:
        pg_cursor.execute(
            f"""
            SELECT setval(
                pg_get_serial_sequence(%s, 'id'),
                COALESCE((SELECT MAX(id) FROM {table}), 1),
                (SELECT COUNT(*) > 0 FROM {table})
            )
            """,
            (table,),
        )


def migrate_sqlite_to_postgres(
    sqlite_path: str | None = None,
    postgres_url: str | None = None,
    dry_run: bool = False,
    archive_marker: bool = False,
    quiet: bool = False,
) -> dict[str, Any]:
    """
    Migrates all existing data from a legacy SQLite database file into PostgreSQL.
    Safe to re-run (idempotent).
    """
    source_path = sqlite_path or LEGACY_SQLITE_PATH
    target_dsn = postgres_url or DATABASE_URL

    if not source_path or not os.path.exists(source_path):
        if not quiet:
            print(f"[MIGRATE] No SQLite database found at '{source_path}'. Skipping.")
        return {
            "status": "skipped",
            "reason": "sqlite_file_not_found",
            "sqlite_path": source_path,
            "tables": {},
        }

    if os.path.getsize(source_path) == 0:
        if not quiet:
            print(f"[MIGRATE] SQLite database '{source_path}' is empty. Skipping.")
        return {
            "status": "skipped",
            "reason": "sqlite_file_empty",
            "sqlite_path": source_path,
            "tables": {},
        }

    sqlite_uri = f"file:{Path(source_path).resolve().as_posix()}?mode=ro"
    src_conn = sqlite3.connect(sqlite_uri, uri=True, timeout=30.0)
    src_conn.row_factory = sqlite3.Row

    try:
        src_cursor = src_conn.cursor()
        present_tables = [t for t in MIGRATION_TABLES if _table_exists(src_cursor, t)]
        if not present_tables:
            if not quiet:
                print(
                    f"[MIGRATE] No known Automate tables found in '{source_path}'. Skipping."
                )
            return {
                "status": "skipped",
                "reason": "no_source_tables",
                "sqlite_path": source_path,
                "tables": {},
            }

        if not quiet:
            print(
                f"[MIGRATE] Starting live migration: '{source_path}' -> '{_mask_dsn(target_dsn)}' "
                f"(dry_run={dry_run})"
            )

        # Ensure PostgreSQL tables & indexes exist before migrating
        init_db(target_dsn)

        report: dict[str, dict[str, Any]] = {}
        pg_conn = get_db_connection(target_dsn)

        try:
            pg_cursor = pg_conn.cursor()
            user_id_map: dict[int, int] = {}

            if "system_users" in present_tables:
                src_cnt, mig_cnt, user_id_map = _migrate_system_users(
                    src_cursor, pg_cursor
                )
                report["system_users"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": 0,
                }

            if "user_requests" in present_tables:
                src_cnt, mig_cnt = _migrate_user_requests(src_cursor, pg_cursor)
                report["user_requests"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": 0,
                }

            if "user_sessions" in present_tables:
                src_cnt, mig_cnt, skipped = _migrate_user_sessions(
                    src_cursor, pg_cursor, user_id_map
                )
                report["user_sessions"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": skipped,
                }

            if "refresh_tokens" in present_tables:
                src_cnt, mig_cnt, skipped = _migrate_refresh_tokens(
                    src_cursor, pg_cursor
                )
                report["refresh_tokens"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": skipped,
                }

            if "audit_logs" in present_tables:
                src_cnt, mig_cnt = _migrate_audit_logs(
                    src_cursor, pg_cursor, user_id_map
                )
                report["audit_logs"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": 0,
                }

            if "sync_history" in present_tables:
                src_cnt, mig_cnt = _migrate_sync_history(src_cursor, pg_cursor)
                report["sync_history"] = {
                    "source": src_cnt,
                    "migrated": mig_cnt,
                    "skipped": 0,
                }

            _sync_sequences(pg_cursor)

            # Verify target PostgreSQL counts
            for table, stats in report.items():
                pg_cursor.execute(f"SELECT COUNT(*) AS cnt FROM {table}")
                target_cnt = int(pg_cursor.fetchone()["cnt"])
                stats["target"] = target_cnt
                expected_min = stats["source"] - stats["skipped"]
                stats["verified"] = target_cnt >= expected_min

            if dry_run:
                pg_conn.rollback()
            else:
                pg_conn.commit()
        except Exception:
            pg_conn.rollback()
            raise
        finally:
            pg_conn.close()
    finally:
        src_conn.close()

    result = {
        "status": "dry_run" if dry_run else "completed",
        "sqlite_path": os.path.abspath(source_path),
        "postgres_url": _mask_dsn(target_dsn),
        "tables": report,
    }

    if archive_marker and not dry_run:
        marker_path = f"{source_path}.migrated"
        payload = {
            **result,
            "migrated_at": datetime.now(UTC).isoformat(),
        }
        with open(marker_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
        result["marker_path"] = os.path.abspath(marker_path)

    if not quiet:
        for table, stats in report.items():
            print(
                f"  - {table}: source={stats['source']}, migrated={stats['migrated']}, "
                f"skipped={stats['skipped']}, target={stats['target']}, verified={stats['verified']}"
            )
        print(f"[MIGRATE] Migration {result['status']}.")

    return result


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Live-migrate data from legacy SQLite (automate.db) to PostgreSQL."
    )
    parser.add_argument(
        "--sqlite-path",
        default=None,
        help="Path to source SQLite database file (default: AUTOMATE_DB_PATH or data/automate.db)",
    )
    parser.add_argument(
        "--postgres-url",
        default=None,
        help="Target PostgreSQL connection DSN (default: DATABASE_URL)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run migration checks inside a transaction and roll back without committing",
    )
    parser.add_argument(
        "--archive",
        action="store_true",
        help="Write a <sqlite-path>.migrated marker file after successful migration",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress informational output",
    )

    args = parser.parse_args()

    try:
        migrate_sqlite_to_postgres(
            sqlite_path=args.sqlite_path,
            postgres_url=args.postgres_url,
            dry_run=args.dry_run,
            archive_marker=args.archive,
            quiet=args.quiet,
        )
    except Exception as exc:
        print(f"[ERROR] Live migration failed: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
