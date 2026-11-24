"""
Database Module for User Request Forms (PostgreSQL 18 normalized schema v2).
Uses PostgreSQL (psycopg v3) for persistent storage with:
- Normalized master & junction tables: hospitals, account_types, request_hospitals, request_accounts
- Request closure audit & status transition history: completed_by, completed_at, request_status_history
- PDPA-compliant citizen ID storage: Fernet-encrypted citizen_id + HMAC-SHA256 hash (derived from SECRET_KEY) + last 4 digits
- Strict types: TIMESTAMPTZ, BOOLEAN, UUID, JSONB, INET
"""

import base64
import csv
import hashlib
import hmac
import io
import ipaddress
import json
import logging
import os
import re
import secrets
import threading
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import psycopg
from cryptography.fernet import Fernet, InvalidToken
from psycopg.rows import dict_row
from werkzeug.security import check_password_hash, generate_password_hash

from .config import (  # noqa: F401
    ADMIN_PASSWORD,
    ADMIN_USERNAME,
    DATABASE_URL,
    SECRET_KEY,
    load_env,
)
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
    "ชื่อผู้เขียน (ภาษาไทย)",
    "ชื่อผู้เขียน (ภาษาอังกฤษ)",
    "รหัสพนักงานผู้เขียน",
]

ACCOUNT_TYPE_KEY_MAP = {
    "AD": "Domain Phyathai (AD)",
    "EMAIL": "E-mail (มีค่าใช้จ่าย)",
    "EXT_WEB_APP": "External Web App",
    "INTERNET": "Internet",
    "VPN": "VPN (เฉพาะรังสีแพทย์)",
}

VALID_REQ_TYPES = (
    "ขอ Username",
    "ขอ Reset Password",
    "ขอเพิ่ม/เปลี่ยนสิทธิ์",
    "ขอยกเลิกผู้ใช้",
    "ไม่ระบุ",
)


def _clean_text(val: Any) -> str | None:
    """Converts blank strings, dashes, and placeholder nulls to None."""
    if val is None:
        return None
    s = str(val).strip()
    if not s or re.fullmatch(r"[-—_]+", s) or s.lower() in ("no data", "n/a", "none", "null"):
        return None
    return s


def _clean_emp_id(val: Any) -> str | None:
    s = _clean_text(val)
    if not s or re.fullmatch(r"0+", s):
        return None
    return s


def _normalize_req_type(val: Any) -> str:
    s = normalize_thai_text(val) if val else ""
    s = s.strip()
    return s if s in VALID_REQ_TYPES else "ไม่ระบุ"


def _resolve_pepper_bytes() -> bytes:
    """Derives citizen ID HMAC key bytes deterministically from SECRET_KEY."""
    derived = hmac.new(
        SECRET_KEY.encode("utf-8"), b"citizen_id_pepper_v1", hashlib.sha256
    ).hexdigest()
    return derived.encode("utf-8")


def _get_citizen_id_fernet() -> Fernet:
    """Derives a Fernet encryption key deterministically from SECRET_KEY."""
    key_bytes = hmac.new(
        SECRET_KEY.encode("utf-8"), b"citizen_id_enc_v1", hashlib.sha256
    ).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


def encrypt_citizen_id(raw_citizen_id: str | None) -> str | None:
    """Encrypts citizen_id for at-rest storage; never returns plaintext."""
    if not raw_citizen_id:
        return None
    return _get_citizen_id_fernet().encrypt(raw_citizen_id.encode("utf-8")).decode("utf-8")


def decrypt_citizen_id(encrypted_citizen_id: str | None) -> str | None:
    """Decrypts stored citizen_id for authorized backend responses."""
    if not encrypted_citizen_id:
        return None
    try:
        return (
            _get_citizen_id_fernet()
            .decrypt(encrypted_citizen_id.encode("utf-8"))
            .decode("utf-8")
        )
    except InvalidToken:
        return None


def compute_citizen_id_hmac(raw_citizen_id: str | None) -> tuple[str | None, str | None]:
    """
    Computes PDPA-safe (citizen_id_hash, citizen_id_last4) from raw citizen ID input.
    Returns (None, None) when blank or all zeros.
    """
    if not raw_citizen_id:
        return None, None
    digits = re.sub(r"\D", "", str(raw_citizen_id))
    if not digits or set(digits) == {"0"}:
        return None, None
    digest = hmac.new(_resolve_pepper_bytes(), digits.encode("utf-8"), hashlib.sha256).hexdigest()
    last4 = digits[-4:] if len(digits) >= 4 else None
    return digest, last4


def _coerce_uuid_str(val: str | None) -> str:
    s = (val or "").strip()
    try:
        return str(uuid.UUID(s))
    except Exception:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"automate:{s or uuid.uuid4().hex}"))


def _safe_inet(ip_address: str | None) -> str | None:
    s = (ip_address or "").strip()
    if not s or s.lower() == "internal":
        return None
    try:
        return str(ipaddress.ip_address(s))
    except ValueError:
        return None


def _pg_dict_row(cursor: psycopg.Cursor[Any]):
    """Row factory that normalizes datetime, UUID, and INET values to clean JSON primitives."""
    base_maker = dict_row(cursor)

    def make_row(values: Sequence[Any]) -> dict[str, Any]:
        row = base_maker(values)
        for key, value in row.items():
            if isinstance(value, datetime):
                dt = (
                    value.astimezone(UTC)
                    if value.tzinfo is not None
                    else value.replace(tzinfo=UTC)
                )
                row[key] = dt.isoformat()
            elif isinstance(value, uuid.UUID):
                row[key] = str(value)
            elif isinstance(value, (ipaddress.IPv4Address, ipaddress.IPv6Address)):
                row[key] = str(value)
        return row

    return make_row


def _resolve_dsn(dsn: str | None = None) -> str:
    if dsn:
        if not dsn.startswith(("postgresql://", "postgres://")):
            raise ValueError(
                "Only PostgreSQL DSNs (postgresql:// or postgres://) are supported."
            )
        return dsn
    return DATABASE_URL


def _mask_dsn(dsn: str) -> str:
    """Masks password in a PostgreSQL connection URI for safe diagnostics output."""
    try:
        parsed = urlsplit(dsn)
        if parsed.password is None:
            return dsn
        netloc = parsed.hostname or ""
        if parsed.port:
            netloc = f"{netloc}:{parsed.port}"
        if parsed.username:
            netloc = f"{parsed.username}:***@{netloc}"
        return urlunsplit(
            (parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment)
        )
    except Exception:
        return "postgresql://***"


_INIT_DB_ADVISORY_LOCK_KEY = 0x4155544F_494E4954  # "AUTOINIT"
_init_db_lock = threading.Lock()
_initialized_dsns: set[str] = set()


def get_db_connection(dsn: str | None = None) -> psycopg.Connection[Any]:
    target_dsn = _resolve_dsn(dsn)
    return psycopg.connect(target_dsn, row_factory=_pg_dict_row, connect_timeout=30)


def ensure_db_initialized(dsn: str | None = None) -> None:
    """Initializes the database schema once per DSN in the current process."""
    target_dsn = _resolve_dsn(dsn)
    if target_dsn in _initialized_dsns:
        return
    with _init_db_lock:
        if target_dsn in _initialized_dsns:
            return
        _init_db_locked(target_dsn)


def init_db(dsn: str | None = None) -> None:
    """Initializes PostgreSQL 18 normalized schema tables, triggers, indexes, and master seeds."""
    target_dsn = _resolve_dsn(dsn)
    with _init_db_lock:
        _init_db_locked(target_dsn)


def _init_db_locked(dsn: str) -> None:
    """Executes schema initialization under _init_db_lock and a PostgreSQL advisory lock."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        # Serialize DDL across processes/workers to prevent PostgreSQL "tuple concurrently updated"
        cursor.execute(
            "SELECT pg_advisory_xact_lock(%s)",
            (_INIT_DB_ADVISORY_LOCK_KEY,),
        )

        # Enable pg_trgm if missing (guarded so non-superusers don't fail if already installed)
        cursor.execute("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")
        if not cursor.fetchone():
            try:
                cursor.execute("SAVEPOINT sp_trgm")
                cursor.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
                cursor.execute("RELEASE SAVEPOINT sp_trgm")
            except Exception:
                cursor.execute("ROLLBACK TO SAVEPOINT sp_trgm")

        cursor.execute(
            """
            CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $$
            BEGIN
                NEW.updated_at := CURRENT_TIMESTAMP;
                RETURN NEW;
            END;
            $$;
            """
        )

        # 1. hospitals
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.hospitals (
                id              INTEGER GENERATED ALWAYS AS IDENTITY,
                code            TEXT NOT NULL,
                name_th         TEXT NOT NULL,
                name_en         TEXT,
                hospital_group  TEXT NOT NULL,
                is_active       BOOLEAN NOT NULL DEFAULT TRUE,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_hospitals PRIMARY KEY (id),
                CONSTRAINT uq_hospitals_code UNIQUE (code),
                CONSTRAINT uq_hospitals_name_th UNIQUE (name_th),
                CONSTRAINT chk_hospitals_code_format CHECK (code = upper(btrim(code)) AND btrim(code) <> ''),
                CONSTRAINT chk_hospitals_name_th_not_blank CHECK (btrim(name_th) <> ''),
                CONSTRAINT chk_hospitals_name_en_not_blank CHECK (name_en IS NULL OR btrim(name_en) <> ''),
                CONSTRAINT chk_hospitals_group CHECK (hospital_group IN ('phyathai', 'paolo', 'prasit', 'other'))
            )
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_hospitals_updated_at
            BEFORE UPDATE ON public.hospitals
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 2. account_types
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.account_types (
                id              INTEGER GENERATED ALWAYS AS IDENTITY,
                code            TEXT NOT NULL,
                name_th         TEXT NOT NULL,
                name_en         TEXT,
                sort_order      SMALLINT NOT NULL DEFAULT 0,
                is_active       BOOLEAN NOT NULL DEFAULT TRUE,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_account_types PRIMARY KEY (id),
                CONSTRAINT uq_account_types_code UNIQUE (code),
                CONSTRAINT uq_account_types_name_th UNIQUE (name_th),
                CONSTRAINT chk_account_types_code_format CHECK (code = upper(btrim(code)) AND btrim(code) <> ''),
                CONSTRAINT chk_account_types_name_th_not_blank CHECK (btrim(name_th) <> ''),
                CONSTRAINT chk_account_types_name_en_not_blank CHECK (name_en IS NULL OR btrim(name_en) <> ''),
                CONSTRAINT chk_account_types_sort_order CHECK (sort_order >= 0)
            )
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_account_types_updated_at
            BEFORE UPDATE ON public.account_types
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 3. system_users
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.system_users (
                id                    INTEGER GENERATED ALWAYS AS IDENTITY,
                username              TEXT NOT NULL,
                password_hash         TEXT NOT NULL,
                full_name             TEXT,
                role                  TEXT NOT NULL,
                must_change_password  BOOLEAN NOT NULL DEFAULT TRUE,
                is_active             BOOLEAN NOT NULL DEFAULT TRUE,
                created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_system_users PRIMARY KEY (id),
                CONSTRAINT uq_system_users_username UNIQUE (username),
                CONSTRAINT chk_system_users_username_lower CHECK (username = lower(btrim(username)) AND btrim(username) <> ''),
                CONSTRAINT chk_system_users_password_hash_not_blank CHECK (btrim(password_hash) <> ''),
                CONSTRAINT chk_system_users_full_name_not_blank CHECK (full_name IS NULL OR btrim(full_name) <> ''),
                CONSTRAINT chk_system_users_role CHECK (role IN ('admin', 'operator', 'audit'))
            )
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_system_users_updated_at
            BEFORE UPDATE ON public.system_users
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 4. user_requests
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.user_requests (
                id                BIGINT GENERATED ALWAYS AS IDENTITY,
                ref_no            TEXT NOT NULL,
                req_type          TEXT NOT NULL DEFAULT 'ไม่ระบุ',
                name_th           TEXT,
                name_en           TEXT,
                employee_id       TEXT,
                citizen_id        TEXT,
                citizen_id_hash   CHAR(64),
                citizen_id_last4  CHAR(4),
                position          TEXT,
                department_affil  TEXT,
                division          TEXT,
                department        TEXT,
                additional_info   TEXT,
                submitter_name_th TEXT,
                submitter_name_en TEXT,
                submitter_employee_id TEXT,
                proxy_parse_warning TEXT,
                status            TEXT NOT NULL DEFAULT 'pending',
                completed_by      INTEGER,
                completed_at      TIMESTAMPTZ,
                created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_user_requests PRIMARY KEY (id),
                CONSTRAINT uq_user_requests_ref_no UNIQUE (ref_no),
                CONSTRAINT fk_user_requests_completed_by
                    FOREIGN KEY (completed_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_user_requests_ref_no_not_blank CHECK (btrim(ref_no) <> ''),
                CONSTRAINT chk_user_requests_req_type CHECK (
                    req_type IN ('ขอ Username', 'ขอ Reset Password', 'ขอเพิ่ม/เปลี่ยนสิทธิ์', 'ขอยกเลิกผู้ใช้', 'ไม่ระบุ')
                ),
                CONSTRAINT chk_user_requests_status CHECK (
                    status IN ('pending', 'in_progress', 'completed', 'rejected', 'cancelled')
                ),
                CONSTRAINT chk_user_requests_citizen_hash_hex CHECK (
                    citizen_id_hash IS NULL OR citizen_id_hash ~ '^[0-9a-f]{64}$'
                ),
                CONSTRAINT chk_user_requests_citizen_last4_digits CHECK (
                    citizen_id_last4 IS NULL OR citizen_id_last4 ~ '^[0-9]{4}$'
                ),
                CONSTRAINT chk_user_requests_citizen_pair CHECK (
                    (citizen_id_hash IS NULL AND citizen_id_last4 IS NULL)
                    OR (citizen_id_hash IS NOT NULL)
                ),
                CONSTRAINT chk_user_requests_completed_state CHECK (
                    (status = 'completed' AND completed_at IS NOT NULL)
                    OR (status <> 'completed' AND completed_at IS NULL AND completed_by IS NULL)
                )
            )
            """
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ALTER COLUMN req_type SET DEFAULT 'ไม่ระบุ'"
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS citizen_id TEXT"
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_th TEXT"
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_en TEXT"
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_employee_id TEXT"
        )
        cursor.execute(
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS proxy_parse_warning TEXT"
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_updated_at
            BEFORE UPDATE ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 5. request_hospitals
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.request_hospitals (
                id           BIGINT GENERATED ALWAYS AS IDENTITY,
                request_id   BIGINT NOT NULL,
                hospital_id  INTEGER NOT NULL,
                raw_label    TEXT,
                created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_request_hospitals PRIMARY KEY (id),
                CONSTRAINT uq_request_hospitals_pair UNIQUE (request_id, hospital_id),
                CONSTRAINT fk_request_hospitals_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_request_hospitals_hospital
                    FOREIGN KEY (hospital_id) REFERENCES public.hospitals(id) ON DELETE RESTRICT
            )
            """
        )

        # 6. request_accounts
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.request_accounts (
                id                    BIGINT GENERATED ALWAYS AS IDENTITY,
                request_id            BIGINT NOT NULL,
                account_type_id       INTEGER NOT NULL,
                raw_value             TEXT NOT NULL DEFAULT 'Y',
                provisioned_username  TEXT,
                created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_request_accounts PRIMARY KEY (id),
                CONSTRAINT uq_request_accounts_pair UNIQUE (request_id, account_type_id),
                CONSTRAINT fk_request_accounts_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_request_accounts_account_type
                    FOREIGN KEY (account_type_id) REFERENCES public.account_types(id) ON DELETE RESTRICT
            )
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_request_accounts_updated_at
            BEFORE UPDATE ON public.request_accounts
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 7. request_status_history + status triggers
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.request_status_history (
                id                   BIGINT GENERATED ALWAYS AS IDENTITY,
                request_id           BIGINT NOT NULL,
                from_status          TEXT,
                to_status            TEXT NOT NULL,
                changed_by           INTEGER,
                changed_by_username  TEXT,
                note                 TEXT,
                changed_at           TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_request_status_history PRIMARY KEY (id),
                CONSTRAINT fk_req_status_history_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_req_status_history_changed_by
                    FOREIGN KEY (changed_by) REFERENCES public.system_users(id) ON DELETE SET NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE FUNCTION public.fn_handle_request_status_change()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
                    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
                        NEW.completed_at := CURRENT_TIMESTAMP;
                    ELSIF NEW.status <> 'completed' THEN
                        NEW.completed_at := NULL;
                        NEW.completed_by := NULL;
                    END IF;
                ELSIF TG_OP = 'INSERT' AND NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
                    NEW.completed_at := CURRENT_TIMESTAMP;
                END IF;
                RETURN NEW;
            END;
            $$;
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_before_status
            BEFORE INSERT OR UPDATE OF status ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_handle_request_status_change()
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE FUNCTION public.fn_log_request_status_history()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_actor_id       INTEGER;
                v_actor_username TEXT;
            BEGIN
                IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
                    v_actor_id := COALESCE(
                        NEW.completed_by,
                        NULLIF(current_setting('app.current_user_id', TRUE), '')::INTEGER
                    );
                    IF v_actor_id IS NOT NULL THEN
                        SELECT username INTO v_actor_username
                        FROM public.system_users
                        WHERE id = v_actor_id;
                    ELSE
                        v_actor_username := NULLIF(current_setting('app.current_username', TRUE), '');
                    END IF;
                    INSERT INTO public.request_status_history (
                        request_id, from_status, to_status, changed_by, changed_by_username, changed_at
                    ) VALUES (
                        NEW.id,
                        CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
                        NEW.status,
                        v_actor_id,
                        v_actor_username,
                        CURRENT_TIMESTAMP
                    );
                END IF;
                RETURN NEW;
            END;
            $$;
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_after_status_history
            AFTER INSERT OR UPDATE OF status ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_log_request_status_history()
            """
        )

        # 8. user_sessions
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.user_sessions (
                id           UUID DEFAULT gen_random_uuid(),
                user_id      INTEGER NOT NULL,
                device_info  TEXT,
                status       TEXT NOT NULL DEFAULT 'active',
                created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                expires_at   TIMESTAMPTZ NOT NULL,
                revoked_at   TIMESTAMPTZ,
                CONSTRAINT pk_user_sessions PRIMARY KEY (id),
                CONSTRAINT fk_user_sessions_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE CASCADE,
                CONSTRAINT chk_user_sessions_status CHECK (status IN ('active', 'revoked', 'expired')),
                CONSTRAINT chk_user_sessions_expires_order CHECK (expires_at > created_at)
            )
            """
        )

        # 9. refresh_tokens
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.refresh_tokens (
                id                    BIGINT GENERATED ALWAYS AS IDENTITY,
                session_id            UUID NOT NULL,
                token_hash            CHAR(64) NOT NULL,
                created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                expires_at            TIMESTAMPTZ NOT NULL,
                revoked_at            TIMESTAMPTZ,
                replaced_by_token_id  BIGINT,
                CONSTRAINT pk_refresh_tokens PRIMARY KEY (id),
                CONSTRAINT uq_refresh_tokens_token_hash UNIQUE (token_hash),
                CONSTRAINT fk_refresh_tokens_session
                    FOREIGN KEY (session_id) REFERENCES public.user_sessions(id) ON DELETE CASCADE,
                CONSTRAINT fk_refresh_tokens_replaced_by
                    FOREIGN KEY (replaced_by_token_id) REFERENCES public.refresh_tokens(id) ON DELETE SET NULL
            )
            """
        )

        # 10. audit_logs
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.audit_logs (
                id           BIGINT GENERATED ALWAYS AS IDENTITY,
                "timestamp"  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                user_id      INTEGER,
                username     TEXT,
                role         TEXT,
                action       TEXT NOT NULL,
                target_type  TEXT,
                target_id    TEXT,
                details      JSONB,
                ip_address   INET,
                status       TEXT NOT NULL DEFAULT 'success',
                CONSTRAINT pk_audit_logs PRIMARY KEY (id),
                CONSTRAINT fk_audit_logs_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_audit_logs_status CHECK (status IN ('success', 'failed'))
            )
            """
        )

        # 11. sync_history
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.sync_history (
                id                    UUID DEFAULT gen_random_uuid(),
                scope                 TEXT NOT NULL,
                source                TEXT NOT NULL DEFAULT 'manual',
                status                TEXT NOT NULL,
                records_count         INTEGER NOT NULL DEFAULT 0,
                message               TEXT,
                triggered_by_user_id  INTEGER,
                triggered_by          TEXT,
                started_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                finished_at           TIMESTAMPTZ,
                logs                  TEXT,
                CONSTRAINT pk_sync_history PRIMARY KEY (id),
                CONSTRAINT fk_sync_history_triggered_by_user
                    FOREIGN KEY (triggered_by_user_id) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_sync_history_scope CHECK (scope IN ('all', 'paolo', 'phyathai', 'prasit')),
                CONSTRAINT chk_sync_history_source CHECK (source IN ('manual', 'auto')),
                CONSTRAINT chk_sync_history_status CHECK (status IN ('running', 'completed', 'error', 'cancelled'))
            )
            """
        )

        # 12. request_audit_trails (portal Audit Trails per request)
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.request_audit_trails (
                id          BIGINT GENERATED ALWAYS AS IDENTITY,
                request_id  BIGINT NOT NULL,
                ref_no      TEXT NOT NULL,
                seq         INTEGER NOT NULL DEFAULT 1,
                action_by   TEXT NOT NULL DEFAULT '',
                action      TEXT NOT NULL DEFAULT '',
                status      TEXT NOT NULL DEFAULT '',
                comment     TEXT NOT NULL DEFAULT '',
                action_at   TEXT NOT NULL DEFAULT '',
                raw_data    TEXT NOT NULL DEFAULT '',
                synced_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_request_audit_trails PRIMARY KEY (id),
                CONSTRAINT fk_request_audit_trails_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE
            )
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_request_audit_trails_ref_no
            ON public.request_audit_trails (ref_no, seq)
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_request_audit_trails_request_id
            ON public.request_audit_trails (request_id, seq)
            """
        )

        # 13. user_hospitals (M:N responsibility mapping: system_users <-> hospitals)
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.user_hospitals (
                id           BIGINT GENERATED ALWAYS AS IDENTITY,
                user_id      INTEGER NOT NULL,
                hospital_id  INTEGER NOT NULL,
                created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_user_hospitals PRIMARY KEY (id),
                CONSTRAINT uq_user_hospitals_pair UNIQUE (user_id, hospital_id),
                CONSTRAINT fk_user_hospitals_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE CASCADE,
                CONSTRAINT fk_user_hospitals_hospital
                    FOREIGN KEY (hospital_id) REFERENCES public.hospitals(id) ON DELETE CASCADE
            )
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_user_hospitals_hospital_user
            ON public.user_hospitals (hospital_id, user_id)
            """
        )

        # 14. request_assignees (M:N assigned operators per request)
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.request_assignees (
                id                 BIGINT GENERATED ALWAYS AS IDENTITY,
                request_id         BIGINT NOT NULL,
                user_id            INTEGER NOT NULL,
                assignment_source  TEXT NOT NULL DEFAULT 'auto',
                assigned_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_request_assignees PRIMARY KEY (id),
                CONSTRAINT uq_request_assignees_pair UNIQUE (request_id, user_id),
                CONSTRAINT fk_request_assignees_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_request_assignees_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE CASCADE,
                CONSTRAINT chk_request_assignees_source
                    CHECK (assignment_source IN ('auto', 'manual'))
            )
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_request_assignees_user_request
            ON public.request_assignees (user_id, request_id)
            """
        )

        # Seed master tables if empty
        cursor.execute(
            """
            INSERT INTO public.account_types (code, name_th, name_en, sort_order)
            VALUES
                ('AD',          'Domain Phyathai (AD)', 'Active Directory Domain',  10),
                ('EMAIL',       'E-mail (มีค่าใช้จ่าย)',    'Email Account',            20),
                ('EXT_WEB_APP', 'External Web App',     'External Web Application', 30),
                ('INTERNET',    'Internet',             'Internet Access',          40),
                ('VPN',         'VPN (เฉพาะรังสีแพทย์)',  'VPN (Radiologist Only)',   50)
            ON CONFLICT (code) DO NOTHING
            """
        )
        # Migrate legacy hospital codes before seeding
        for old_code, new_code in (
            ("PY1", "PT1"),
            ("PY2", "PT2"),
            ("PY3", "PT3"),
            ("PYN", "PTN"),
            ("PYS", "PTS"),
            ("PLP", "PLD"),
        ):
            cursor.execute(
                """
                UPDATE public.hospitals
                SET code = %s
                WHERE code = %s
                  AND NOT EXISTS (SELECT 1 FROM public.hospitals WHERE code = %s)
                """,
                (new_code, old_code, new_code),
            )
        cursor.execute(
            """
            UPDATE public.hospitals
            SET is_active = FALSE
            WHERE code = 'PPG'
              AND is_active = TRUE
            """
        )

        cursor.execute(
            """
            INSERT INTO public.hospitals (id, code, name_th, name_en, hospital_group, is_active)
            OVERRIDING SYSTEM VALUE
            VALUES
                (37,  'PTN', 'รพ. พญาไท นวมินทร์',    'Phyathai Nawamin Hospital',      'phyathai', TRUE),
                (50,  'PLK', 'รพ. เปาโล เกษตร',       'Paolo Kaset Hospital',           'paolo',    TRUE),
                (51,  'PLD', 'รพ. เปาโล พระประแดง',   'Paolo Phrapradaeng Hospital',    'paolo',    TRUE),
                (52,  'PLS', 'รพ. เปาโล สมุทรปราการ', 'Paolo Samutprakarn Hospital',    'paolo',    TRUE),
                (53,  'PLR', 'รพ. เปาโล รังสิต',      'Paolo Rangsit Hospital',         'paolo',    TRUE),
                (54,  'PLC', 'รพ. เปาโล โชคชัยสี่',    'Paolo Chokchai 4 Hospital',      'paolo',    TRUE),
                (115, 'PT2', 'รพ. พญาไท 2',           'Phyathai 2 Hospital',            'phyathai', TRUE),
                (116, 'PTS', 'รพ. พญาไท ศรีราชา',    'Phyathai Sriracha Hospital',     'phyathai', TRUE),
                (117, 'PTW', 'รพ. พญาไท บ่อวิน',      'Phyathai Bowin Hospital',        'phyathai', TRUE),
                (118, 'PTP', 'รพ. พญาไท พหลโยธิน',    'Phyathai Phaholyothin Hospital', 'prasit',   TRUE),
                (119, 'PT1', 'รพ. พญาไท 1',           'Phyathai 1 Hospital',            'phyathai', TRUE),
                (120, 'PT3', 'รพ. พญาไท 3',           'Phyathai 3 Hospital',            'phyathai', TRUE)
            ON CONFLICT (code) DO UPDATE SET
                name_th        = EXCLUDED.name_th,
                name_en        = EXCLUDED.name_en,
                hospital_group = EXCLUDED.hospital_group,
                is_active      = EXCLUDED.is_active
            """
        )
        cursor.execute(
            """
            SELECT setval(
                pg_get_serial_sequence('public.hospitals', 'id'),
                GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.hospitals), 1),
                TRUE
            )
            """
        )

        # Indexes
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_status_created_at ON public.user_requests (status, created_at DESC)"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_status_created_id ON public.user_requests (status, created_at DESC, id DESC)"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_citizen_hash ON public.user_requests (citizen_id_hash) WHERE citizen_id_hash IS NOT NULL"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_employee_id ON public.user_requests (employee_id) WHERE employee_id IS NOT NULL"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp_id ON public.audit_logs (\"timestamp\" DESC, id DESC)"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_sync_history_started_at ON public.sync_history (started_at DESC)"
        )

        # Encrypt any legacy plaintext citizen_id rows in-place so raw citizen IDs are never kept in DB
        cursor.execute(
            """
            SELECT id, citizen_id, citizen_id_hash, citizen_id_last4
            FROM public.user_requests
            WHERE citizen_id IS NOT NULL
              AND citizen_id <> ''
              AND citizen_id NOT LIKE 'gAAAAA%'
            """
        )
        for legacy_row in cursor.fetchall():
            legacy_raw = legacy_row["citizen_id"]
            encrypted_cid = (
                None if "•" in legacy_raw else encrypt_citizen_id(legacy_raw)
            )
            cid_hash = legacy_row["citizen_id_hash"]
            cid_last4 = legacy_row["citizen_id_last4"]
            if not cid_hash:
                cid_hash, cid_last4 = compute_citizen_id_hmac(legacy_raw)
            cursor.execute(
                """
                UPDATE public.user_requests
                SET citizen_id = %s,
                    citizen_id_hash = %s,
                    citizen_id_last4 = %s
                WHERE id = %s
                """,
                (encrypted_cid, cid_hash, cid_last4, legacy_row["id"]),
            )

        conn.commit()
    finally:
        conn.close()

    seed_initial_admin(dsn=dsn)
    _initialized_dsns.add(dsn)


def natural_sort_key(ref_no: str):
    """Generates a sorting key for Ref No like ITUPTP-26-00499."""
    if not ref_no:
        return ("", [])
    nums = [int(n) for n in re.findall(r"\d+", ref_no)]
    return (ref_no, nums)


def _infer_hospital_group(label: str) -> str:
    low = label.lower()
    if ("พญาไท" in label and "พหล" in label) or "ประสิทธิ" in label:
        return "prasit"
    if "พญาไท" in label or "phyathai" in low:
        return "phyathai"
    if "เปาโล" in label or "paolo" in low:
        return "paolo"
    return "other"


def _hospital_lookup_candidates(label: str) -> list[str]:
    """Returns normalized Thai hospital name variants (โรงพยาบาล <-> รพ.) for lookup."""
    clean = label.strip()
    candidates = [clean]
    if clean.startswith("โรงพยาบาล"):
        rest = clean.removeprefix("โรงพยาบาล").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"รพ.{rest}"])
    elif clean.startswith("รพ."):
        rest = clean.removeprefix("รพ.").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"โรงพยาบาล{rest}", f"โรงพยาบาล {rest}"])
    return list(dict.fromkeys(candidates))


def save_or_update_record(record: dict[str, Any], dsn: str | None = None) -> bool:
    """
    Inserts or updates a request record in normalized PostgreSQL 18 tables:
    user_requests, request_hospitals (M:N), and request_accounts (M:N).
    Encrypts citizen_id and hashes citizen_id with SECRET_KEY-derived keys (PDPA compliant).
    """
    ref_no = (record.get("Ref No") or "").strip()
    if not ref_no:
        ref_no = f"AUTO-{uuid.uuid4().hex[:10].upper()}"

    req_type = _normalize_req_type(record.get("ประเภทการขอ"))
    name_th = _clean_text(normalize_thai_text(record.get("ชื่อผู้ขอ (ภาษาไทย)", "")))
    name_en = _clean_text(record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)"))
    emp_id = _clean_emp_id(record.get("รหัสพนักงานผู้ขอ"))
    raw_cid = record.get("เลขที่บัตรประชาชน")
    cid_digits = re.sub(r"\D", "", str(raw_cid or ""))
    citizen_id = (
        cid_digits
        if len(cid_digits) == 13
        else _clean_text(str(raw_cid or ""))
    )
    if citizen_id and "•" in citizen_id:
        citizen_id = None
    encrypted_citizen_id = encrypt_citizen_id(citizen_id)
    cid_hash, cid_last4 = compute_citizen_id_hmac(raw_cid)
    position = _clean_text(normalize_thai_text(record.get("ตำแหน่ง", "")))
    affil = _clean_text(normalize_thai_text(record.get("สังกัด", "")))
    division = _clean_text(normalize_thai_text(record.get("ฝ่าย", "")))
    department = _clean_text(normalize_thai_text(record.get("แผนก", "")))
    add_info = _clean_text(normalize_thai_text(record.get("ข้อมูลเพิ่มเติม", "")))
    submitter_name_th = _clean_text(normalize_thai_text(record.get("ชื่อผู้เขียน (ภาษาไทย)", "")))
    submitter_name_en = _clean_text(record.get("ชื่อผู้เขียน (ภาษาอังกฤษ)", ""))
    submitter_employee_id = _clean_text(record.get("รหัสพนักงานผู้เขียน", ""))
    proxy_parse_warning = _clean_text(normalize_thai_text(record.get("proxy_parse_warning", "")))

    raw_hospital = record.get("โรงพยาบาล") or record.get("hospital") or ""
    hosp_labels = [
        lbl.strip()
        for lbl in str(normalize_thai_text(raw_hospital)).split(",")
        if _clean_text(lbl) is not None
    ]

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO public.user_requests (
                ref_no, req_type, name_th, name_en, employee_id,
                citizen_id, citizen_id_hash, citizen_id_last4, position,
                department_affil, division, department, additional_info,
                submitter_name_th, submitter_name_en, submitter_employee_id,
                proxy_parse_warning
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (ref_no) DO UPDATE SET
                req_type = EXCLUDED.req_type,
                name_th = COALESCE(EXCLUDED.name_th, public.user_requests.name_th),
                name_en = COALESCE(EXCLUDED.name_en, public.user_requests.name_en),
                employee_id = COALESCE(EXCLUDED.employee_id, public.user_requests.employee_id),
                citizen_id = COALESCE(EXCLUDED.citizen_id, public.user_requests.citizen_id),
                citizen_id_hash = COALESCE(EXCLUDED.citizen_id_hash, public.user_requests.citizen_id_hash),
                citizen_id_last4 = COALESCE(EXCLUDED.citizen_id_last4, public.user_requests.citizen_id_last4),
                position = COALESCE(EXCLUDED.position, public.user_requests.position),
                department_affil = COALESCE(EXCLUDED.department_affil, public.user_requests.department_affil),
                division = COALESCE(EXCLUDED.division, public.user_requests.division),
                department = COALESCE(EXCLUDED.department, public.user_requests.department),
                additional_info = COALESCE(EXCLUDED.additional_info, public.user_requests.additional_info),
                submitter_name_th = COALESCE(EXCLUDED.submitter_name_th, public.user_requests.submitter_name_th),
                submitter_name_en = COALESCE(EXCLUDED.submitter_name_en, public.user_requests.submitter_name_en),
                submitter_employee_id = COALESCE(EXCLUDED.submitter_employee_id, public.user_requests.submitter_employee_id),
                proxy_parse_warning = COALESCE(EXCLUDED.proxy_parse_warning, public.user_requests.proxy_parse_warning)
            RETURNING id
            """,
            (
                ref_no,
                req_type,
                name_th,
                name_en,
                emp_id,
                encrypted_citizen_id,
                cid_hash,
                cid_last4,
                position,
                affil,
                division,
                department,
                add_info,
                submitter_name_th,
                submitter_name_en,
                submitter_employee_id,
                proxy_parse_warning,
            ),
        )
        req_row = cursor.fetchone()
        request_id = req_row["id"]

        # Sync M:N hospitals
        cursor.execute("DELETE FROM public.request_hospitals WHERE request_id = %s", (request_id,))
        for label in dict.fromkeys(hosp_labels):
            candidates = _hospital_lookup_candidates(label)
            cursor.execute(
                """
                SELECT id FROM public.hospitals
                WHERE name_th = ANY(%s) OR code = upper(%s)
                LIMIT 1
                """,
                (candidates, label),
            )
            hosp_row = cursor.fetchone()
            if not hosp_row:
                auto_code = "AUTO_" + hashlib.md5(label.encode("utf-8")).hexdigest()[:8].upper()
                cursor.execute(
                    """
                    INSERT INTO public.hospitals (code, name_th, hospital_group)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (name_th) DO UPDATE SET name_th = EXCLUDED.name_th
                    RETURNING id
                    """,
                    (auto_code, label, _infer_hospital_group(label)),
                )
                hosp_row = cursor.fetchone()

            cursor.execute(
                """
                INSERT INTO public.request_hospitals (request_id, hospital_id, raw_label)
                VALUES (%s, %s, %s)
                ON CONFLICT (request_id, hospital_id) DO NOTHING
                """,
                (request_id, hosp_row["id"], label),
            )

        # Sync M:N requested accounts
        cursor.execute("DELETE FROM public.request_accounts WHERE request_id = %s", (request_id,))
        for code, form_key in ACCOUNT_TYPE_KEY_MAP.items():
            raw_val = _clean_text(record.get(form_key))
            if raw_val:
                cursor.execute(
                    """
                    INSERT INTO public.request_accounts (request_id, account_type_id, raw_value)
                    SELECT %s, id, %s
                    FROM public.account_types
                    WHERE code = %s
                    ON CONFLICT (request_id, account_type_id)
                    DO UPDATE SET raw_value = EXCLUDED.raw_value
                    """,
                    (request_id, raw_val, code),
                )

        # Auto-assign responsible operators based on request hospitals
        _auto_assign_request_in_tx(cursor, request_id)

        conn.commit()
        return True
    finally:
        conn.close()


def _auto_assign_request_in_tx(cursor: psycopg.Cursor[Any], request_id: int) -> int:
    """
    Synchronizes 'auto' assignees for a request based on its hospitals and user_hospitals.
    Preserves any 'manual' assignments. Returns the number of currently assigned auto rows.
    """
    cursor.execute(
        """
        SELECT DISTINCT uh.user_id
        FROM public.request_hospitals rh
        INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
        INNER JOIN public.system_users su ON su.id = uh.user_id
        WHERE rh.request_id = %s
          AND su.is_active = TRUE
        """,
        (request_id,),
    )
    target_user_ids = [row["user_id"] for row in cursor.fetchall()]

    if target_user_ids:
        cursor.execute(
            """
            DELETE FROM public.request_assignees
            WHERE request_id = %s
              AND assignment_source = 'auto'
              AND NOT (user_id = ANY(%s))
            """,
            (request_id, target_user_ids),
        )
        for uid in target_user_ids:
            cursor.execute(
                """
                INSERT INTO public.request_assignees (request_id, user_id, assignment_source)
                VALUES (%s, %s, 'auto')
                ON CONFLICT (request_id, user_id) DO NOTHING
                """,
                (request_id, uid),
            )
    else:
        cursor.execute(
            """
            DELETE FROM public.request_assignees
            WHERE request_id = %s
              AND assignment_source = 'auto'
            """,
            (request_id,),
        )
    return len(target_user_ids)


def backfill_unassigned_requests(dsn: str | None = None) -> int:
    """
    Auto-assigns existing requests that currently have no assignees based on user_hospitals.
    Returns the number of requests that received at least one assignee.
    """
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ur.id
            FROM public.user_requests ur
            WHERE NOT EXISTS (
                SELECT 1 FROM public.request_assignees ra WHERE ra.request_id = ur.id
            )
            """
        )
        unassigned_ids = [row["id"] for row in cursor.fetchall()]
        assigned_count = 0
        for req_id in unassigned_ids:
            if _auto_assign_request_in_tx(cursor, req_id) > 0:
                assigned_count += 1
        conn.commit()
        return assigned_count
    finally:
        conn.close()


def save_or_update_batch(records: list[dict[str, Any]], dsn: str | None = None) -> int:
    """Saves multiple records in a single batch."""
    ensure_db_initialized(dsn)
    count = 0
    for r in records:
        if save_or_update_record(r, dsn=dsn):
            count += 1
    return count


def _hydrate_requests(
    cursor: psycopg.Cursor[Any],
    rows: list[dict[str, Any]],
    include_history: bool = False,
) -> list[dict[str, Any]]:
    if not rows:
        return []

    req_ids = [r["id"] for r in rows]

    # Batch-fetch affiliated hospitals
    cursor.execute(
        """
        SELECT rh.request_id, h.code, h.name_th, h.hospital_group
        FROM public.request_hospitals rh
        INNER JOIN public.hospitals h ON h.id = rh.hospital_id
        WHERE rh.request_id = ANY(%s)
        ORDER BY rh.id ASC
        """,
        (req_ids,),
    )
    hosp_map: dict[int, list[dict[str, str]]] = {}
    for hr in cursor.fetchall():
        hosp_map.setdefault(hr["request_id"], []).append(
            {
                "code": hr["code"],
                "name_th": hr["name_th"],
                "hospital_group": hr["hospital_group"],
            }
        )

    # Batch-fetch requested account types
    cursor.execute(
        """
        SELECT ra.request_id, at.code, at.name_th, ra.raw_value
        FROM public.request_accounts ra
        INNER JOIN public.account_types at ON at.id = ra.account_type_id
        WHERE ra.request_id = ANY(%s)
        ORDER BY at.sort_order ASC
        """,
        (req_ids,),
    )
    acc_map: dict[int, list[dict[str, Any]]] = {}
    acc_raw_map: dict[int, dict[str, str]] = {}
    for ar in cursor.fetchall():
        rid = ar["request_id"]
        acc_map.setdefault(rid, []).append(
            {
                "code": ar["code"],
                "display_name": ar["name_th"],
                "is_requested": True,
                "notes": ar["raw_value"],
            }
        )
        form_key = ACCOUNT_TYPE_KEY_MAP.get(ar["code"])
        if form_key:
            acc_raw_map.setdefault(rid, {})[form_key] = ar["raw_value"]

    history_map: dict[int, list[dict[str, Any]]] = {}
    if include_history:
        cursor.execute(
            """
            SELECT request_id, from_status, to_status, changed_by,
                   changed_by_username, changed_at, note
            FROM public.request_status_history
            WHERE request_id = ANY(%s)
            ORDER BY changed_at ASC, id ASC
            """,
            (req_ids,),
        )
        for hs in cursor.fetchall():
            history_map.setdefault(hs["request_id"], []).append(
                {
                    "from_status": hs["from_status"],
                    "to_status": hs["to_status"],
                    "changed_by": hs["changed_by"],
                    "changed_by_username": hs["changed_by_username"],
                    "changed_at": hs["changed_at"],
                    "note": hs["note"],
                }
            )

    # Batch-fetch assigned users
    cursor.execute(
        """
        SELECT ra.request_id, ra.user_id, su.username,
               COALESCE(su.full_name, '') AS full_name,
               ra.assignment_source, ra.assigned_at
        FROM public.request_assignees ra
        INNER JOIN public.system_users su ON su.id = ra.user_id
        WHERE ra.request_id = ANY(%s)
        ORDER BY ra.assigned_at ASC, ra.id ASC
        """,
        (req_ids,),
    )
    assignee_map: dict[int, list[dict[str, Any]]] = {}
    for asg in cursor.fetchall():
        assignee_map.setdefault(asg["request_id"], []).append(
            {
                "user_id": asg["user_id"],
                "username": asg["username"],
                "full_name": asg["full_name"],
                "assignment_source": asg["assignment_source"],
                "assigned_at": asg["assigned_at"],
            }
        )

    results: list[dict[str, Any]] = []
    for row in rows:
        rid = row["id"]
        hospitals = hosp_map.get(rid, [])
        accounts = acc_map.get(rid, [])
        raw_acc = acc_raw_map.get(rid, {})
        cid_last4 = row.get("citizen_id_last4")
        full_cid = decrypt_citizen_id(row.get("citizen_id")) or ""

        record: dict[str, Any] = {
            "Ref No": row["ref_no"] or "",
            "ประเภทการขอ": row["req_type"] or "",
            "ชื่อผู้ขอ (ภาษาไทย)": row["name_th"] or "",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": row["name_en"] or "",
            "รหัสพนักงานผู้ขอ": row["employee_id"] or "",
            "เลขที่บัตรประชาชน": full_cid,
            "citizen_id_last4": cid_last4,
            "ตำแหน่ง": row["position"] or "",
            "สังกัด": row["department_affil"] or "",
            "ฝ่าย": row["division"] or "",
            "แผนก": row["department"] or "",
            "Domain Phyathai (AD)": raw_acc.get("Domain Phyathai (AD)", ""),
            "E-mail (มีค่าใช้จ่าย)": raw_acc.get("E-mail (มีค่าใช้จ่าย)", ""),
            "External Web App": raw_acc.get("External Web App", ""),
            "Internet": raw_acc.get("Internet", ""),
            "VPN (เฉพาะรังสีแพทย์)": raw_acc.get("VPN (เฉพาะรังสีแพทย์)", ""),
            "ข้อมูลเพิ่มเติม": row["additional_info"] or "",
            "ชื่อผู้เขียน (ภาษาไทย)": row.get("submitter_name_th") or "",
            "ชื่อผู้เขียน (ภาษาอังกฤษ)": row.get("submitter_name_en") or "",
            "รหัสพนักงานผู้เขียน": row.get("submitter_employee_id") or "",
            "proxy_parse_warning": row.get("proxy_parse_warning") or "",
            "โรงพยาบาล": ", ".join(h["name_th"] for h in hospitals),
            "hospitals": hospitals,
            "accounts": accounts,
            "assignees": assignee_map.get(rid, []),
            "_id": rid,
            "id": rid,
            "_created_at": row["created_at"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "_status": row.get("status") or "pending",
            "status": row.get("status") or "pending",
            "completed_by": row.get("completed_by"),
            "completed_by_username": row.get("completed_by_username"),
            "completed_at": row.get("completed_at"),
        }
        if include_history:
            record["status_history"] = history_map.get(rid, [])
        results.append(record)

    return results


SCOPE_TO_ACCOUNT_CODE: dict[str, str] = {
    "ad": "AD",
    "email": "EMAIL",
    "internet": "INTERNET",
    "webapp": "EXT_WEB_APP",
    "ext_web_app": "EXT_WEB_APP",
    "vpn": "VPN",
}


def get_request_filter_options(dsn: str | None = None) -> dict[str, Any]:
    """Returns hospital and scope (account type) filter options from PostgreSQL."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT code, name_th, name_en, hospital_group
            FROM public.hospitals
            ORDER BY name_th ASC
            """
        )
        hospitals = [dict(row) for row in cursor.fetchall()]

        cursor.execute(
            """
            SELECT code, name_th, name_en, sort_order
            FROM public.account_types
            ORDER BY sort_order ASC, code ASC
            """
        )
        scopes = [dict(row) for row in cursor.fetchall()]

        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role
            FROM public.system_users
            WHERE is_active = TRUE
            ORDER BY username ASC
            """
        )
        assignees = [dict(row) for row in cursor.fetchall()]

        return {
            "hospitals": hospitals,
            "scopes": scopes,
            "assignees": assignees,
        }
    finally:
        conn.close()


def get_all_records(
    search_query: str | None = None,
    status_filter: str | None = None,
    scope_filter: str | None = None,
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Retrieves normalized request records formatted for backward compatibility + v2 metadata."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sql = """
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            WHERE 1=1
        """
        params: list[Any] = []

        if assigned_user_id is not None:
            sql += """ AND EXISTS (
                SELECT 1 FROM public.request_assignees req_a
                WHERE req_a.request_id = ur.id
                  AND req_a.user_id = %s
            )"""
            params.append(assigned_user_id)

        if status_filter in ("pending", "completed"):
            sql += " AND COALESCE(ur.status, 'pending') = %s"
            params.append(status_filter)

        if scope_filter and scope_filter != "all":
            account_code = SCOPE_TO_ACCOUNT_CODE.get(scope_filter.lower())
            if account_code:
                sql += """ AND EXISTS (
                    SELECT 1 FROM public.request_accounts ra
                    JOIN public.account_types at ON at.id = ra.account_type_id
                    WHERE ra.request_id = ur.id
                      AND ra.is_requested = TRUE
                      AND at.code = %s
                )"""
                params.append(account_code)

        if hospital_filter and hospital_filter != "all":
            clean_hosp = hospital_filter.strip()
            if clean_hosp:
                sql += """ AND EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND UPPER(h.code) = UPPER(%s)
                )"""
                params.append(clean_hosp)

        if search_query:
            sq = f"%{search_query.strip()}%"
            sql += """ AND (
                ur.ref_no ILIKE %s OR
                COALESCE(ur.name_th, '') ILIKE %s OR
                COALESCE(ur.name_en, '') ILIKE %s OR
                COALESCE(ur.employee_id, '') ILIKE %s OR
                COALESCE(ur.department, '') ILIKE %s OR
                COALESCE(ur.division, '') ILIKE %s OR
                ur.req_type ILIKE %s OR
                COALESCE(ur.additional_info, '') ILIKE %s OR
                COALESCE(ur.submitter_name_th, '') ILIKE %s OR
                COALESCE(ur.submitter_name_en, '') ILIKE %s OR
                COALESCE(ur.submitter_employee_id, '') ILIKE %s OR
                EXISTS (
                    SELECT 1 FROM public.request_hospitals rh
                    JOIN public.hospitals h ON h.id = rh.hospital_id
                    WHERE rh.request_id = ur.id
                      AND (h.name_th ILIKE %s OR h.code ILIKE %s)
                )
            )"""
            params.extend([sq] * 13)

        cursor.execute(sql, params)
        rows = cursor.fetchall()
        results = _hydrate_requests(cursor, rows, include_history=False)
    finally:
        conn.close()

    results.sort(key=lambda r: natural_sort_key(r.get("Ref No", "")))
    return results


def get_paginated_records(
    search_query: str | None = None,
    status_filter: str = "all",
    scope_filter: str = "all",
    hospital_filter: str | None = None,
    assigned_user_id: int | None = None,
    page: int = 1,
    limit: int = 20,
    sort_by: str = "ref_no",
    order: str = "asc",
    dsn: str | None = None,
) -> dict[str, Any]:
    all_records = get_all_records(
        search_query=search_query,
        status_filter=status_filter,
        scope_filter=scope_filter,
        hospital_filter=hospital_filter,
        assigned_user_id=assigned_user_id,
        dsn=dsn,
    )
    reverse = order.lower() == "desc"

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


def get_requests_summary(
    assigned_user_id: int | None = None, dsn: str | None = None
) -> dict[str, Any]:
    """Returns aggregate counts and top 10 recent records (pending first, then newest)."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        where_clause = ""
        params: list[Any] = []
        if assigned_user_id is not None:
            where_clause = """
                WHERE EXISTS (
                    SELECT 1 FROM public.request_assignees req_a
                    WHERE req_a.request_id = ur.id
                      AND req_a.user_id = %s
                )
            """
            params = [assigned_user_id]

        cursor.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE ur.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE COALESCE(ur.status, 'pending') <> 'completed') AS pending
            FROM public.user_requests ur
            {where_clause}
            """,
            params,
        )
        counts_row = cursor.fetchone() or {}

        cursor.execute(
            f"""
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            {where_clause}
            ORDER BY
                (CASE WHEN COALESCE(ur.status, 'pending') = 'pending' THEN 0 ELSE 1 END) ASC,
                ur.created_at DESC NULLS LAST,
                ur.id DESC
            LIMIT 10
            """,
            params,
        )
        recent_rows = cursor.fetchall()
        recent_records = _hydrate_requests(cursor, recent_rows, include_history=False)

        cursor.execute(
            f"""
            SELECT
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'AD' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS ad,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'EMAIL' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS mailbox,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'INTERNET' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS internet,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'EXT_WEB_APP' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS webapp,
                COUNT(DISTINCT ra.request_id) FILTER (
                    WHERE at.code = 'VPN' AND UPPER(TRIM(COALESCE(ra.raw_value, ''))) = 'Y'
                ) AS vpn
            FROM public.user_requests ur
            LEFT JOIN public.request_accounts ra ON ra.request_id = ur.id
            LEFT JOIN public.account_types at ON at.id = ra.account_type_id
            {where_clause}
            """,
            params,
        )
        ent_row = cursor.fetchone() or {}

        daily_where = (
            f"{where_clause} AND ur.created_at IS NOT NULL"
            if where_clause
            else "WHERE ur.created_at IS NOT NULL"
        )
        cursor.execute(
            f"""
            SELECT
                TO_CHAR((ur.created_at AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD') AS date_key,
                COUNT(*) FILTER (WHERE ur.status = 'completed') AS completed,
                COUNT(*) FILTER (WHERE COALESCE(ur.status, 'pending') <> 'completed') AS pending,
                COUNT(*) AS total
            FROM public.user_requests ur
            {daily_where}
            GROUP BY 1
            ORDER BY 1 DESC
            LIMIT 7
            """,
            params,
        )
        daily_rows = list(reversed(cursor.fetchall()))

        return {
            "total": int(counts_row.get("total") or 0),
            "completed": int(counts_row.get("completed") or 0),
            "pending": int(counts_row.get("pending") or 0),
            "entitlement_counts": {
                "ad": int(ent_row.get("ad") or 0),
                "mailbox": int(ent_row.get("mailbox") or 0),
                "internet": int(ent_row.get("internet") or 0),
                "webapp": int(ent_row.get("webapp") or 0),
                "vpn": int(ent_row.get("vpn") or 0),
            },
            "daily_intake": [
                {
                    "date_key": row["date_key"],
                    "completed": int(row.get("completed") or 0),
                    "pending": int(row.get("pending") or 0),
                    "total": int(row.get("total") or 0),
                }
                for row in daily_rows
            ],
            "recent_records": recent_records,
        }
    finally:
        conn.close()


def is_user_assigned_to_request(
    ref_no: str, user_id: int, dsn: str | None = None
) -> bool:
    """Checks whether the given user_id is assigned to the request identified by ref_no."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT 1
            FROM public.user_requests ur
            INNER JOIN public.request_assignees ra ON ra.request_id = ur.id
            WHERE ur.ref_no = %s
              AND ra.user_id = %s
            LIMIT 1
            """,
            (ref_no, user_id),
        )
        return cursor.fetchone() is not None
    finally:
        conn.close()


def delete_record_by_ref_no(ref_no: str, dsn: str | None = None) -> bool:
    """Deletes a single request record by Ref No (cascades request_hospitals/accounts/history)."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM public.user_requests WHERE ref_no = %s", (ref_no,))
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def toggle_request_status(
    ref_no: str,
    dsn: str | None = None,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
) -> str:
    """Toggles request status between 'pending' and 'completed' and records closer audit."""
    detail = toggle_request_status_detail(
        ref_no=ref_no,
        actor_user_id=actor_user_id,
        actor_username=actor_username,
        dsn=dsn,
    )
    return detail["status"]


def toggle_request_status_detail(
    ref_no: str,
    actor_user_id: int | None = None,
    actor_username: str | None = None,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Toggles status and returns full closure metadata."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT status FROM public.user_requests WHERE ref_no = %s", (ref_no,))
        row = cursor.fetchone()
        if not row:
            return {
                "status": "pending",
                "completed_by": None,
                "completed_by_username": None,
                "completed_at": None,
            }

        current_status = row["status"] or "pending"
        new_status = "completed" if current_status == "pending" else "pending"

        # Expose acting user to request_status_history DB trigger
        cursor.execute(
            "SELECT set_config('app.current_user_id', %s, TRUE)",
            (str(actor_user_id) if actor_user_id is not None else "",),
        )
        cursor.execute(
            "SELECT set_config('app.current_username', %s, TRUE)",
            (actor_username or "",),
        )

        if new_status == "completed":
            cursor.execute(
                """
                UPDATE public.user_requests
                SET status = 'completed',
                    completed_by = %s,
                    completed_at = CURRENT_TIMESTAMP
                WHERE ref_no = %s
                RETURNING status, completed_by, completed_at
                """,
                (actor_user_id, ref_no),
            )
        else:
            cursor.execute(
                """
                UPDATE public.user_requests
                SET status = 'pending',
                    completed_by = NULL,
                    completed_at = NULL
                WHERE ref_no = %s
                RETURNING status, completed_by, completed_at
                """,
                (ref_no,),
            )

        updated = cursor.fetchone()
        conn.commit()
        return {
            "status": updated["status"],
            "completed_by": updated["completed_by"],
            "completed_by_username": actor_username if updated["status"] == "completed" else None,
            "completed_at": updated["completed_at"],
        }
    finally:
        conn.close()


def clear_all_records(dsn: str | None = None) -> None:
    """Clears all records in user_requests and cascaded child tables."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("TRUNCATE TABLE public.user_requests RESTART IDENTITY CASCADE")
        conn.commit()
    finally:
        conn.close()


def export_records_to_csv_string(records: list[dict[str, Any]]) -> str:
    """Exports records to CSV string (excluding citizen ID digits for PDPA safety)."""
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL)
    writer.writeheader()
    for r in records:
        filtered = {col: r.get(col, "") for col in COLUMNS}
        writer.writerow(filtered)
    return output.getvalue()


def get_record_by_ref_no(ref_no: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Retrieves a single normalized request record by Ref No, including status_history."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ur.*, su.username AS completed_by_username
            FROM public.user_requests ur
            LEFT JOIN public.system_users su ON su.id = ur.completed_by
            WHERE ur.ref_no = %s
            """,
            (ref_no,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        hydrated = _hydrate_requests(cursor, [row], include_history=True)
        return hydrated[0]
    finally:
        conn.close()


# ==========================================
# Authentication & User Management (RBAC)
# ==========================================


def seed_initial_admin(
    admin_username: str | None = None,
    admin_password: str | None = None,
    dsn: str | None = None,
) -> None:
    """Seeds default Admin from .env if system_users table has no admin."""
    load_env()
    uname = (
        (admin_username or os.environ.get("ADMIN_USERNAME") or ADMIN_USERNAME)
        .strip()
        .lower()
    )
    pword = (
        admin_password
        if admin_password is not None
        else (os.environ.get("ADMIN_PASSWORD") or ADMIN_PASSWORD)
    )

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM public.system_users WHERE username = %s", (uname,))
        existing = cursor.fetchone()

        if not existing:
            cursor.execute("SELECT id FROM public.system_users WHERE role = 'admin'")
            any_admin = cursor.fetchone()
            if not any_admin:
                generated_password = False
                effective_password = pword.strip() if pword else ""
                if not effective_password:
                    effective_password = secrets.token_urlsafe(12)
                    generated_password = True
                pwd_hash = generate_password_hash(effective_password)
                cursor.execute(
                    """
                    INSERT INTO public.system_users (
                        username, password_hash, full_name, role,
                        must_change_password, is_active
                    )
                    VALUES (%s, %s, %s, 'admin', TRUE, TRUE)
                    """,
                    (uname, pwd_hash, "Administrator (Default)"),
                )
                conn.commit()
                if generated_password:
                    banner = (
                        "\n====================================================================\n"
                        "[AccessOps] Initial administrator account created\n"
                        f"  Username : {uname}\n"
                        f"  Password : {effective_password}\n"
                        "Please log in and change this temporary password immediately.\n"
                        "===================================================================="
                    )
                    logging.getLogger("uvicorn.error").warning(banner)
                    print(banner, flush=True)
    finally:
        conn.close()


def authenticate_user(
    username: str, password: str, dsn: str | None = None
) -> dict[str, Any] | None:
    """Verifies username and password. Returns user dict or None."""
    ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    if not uname or not password:
        return None

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, password_hash, full_name, role,
                   must_change_password, is_active, created_at
            FROM public.system_users
            WHERE username = %s
            """,
            (uname,),
        )
        row = cursor.fetchone()
    finally:
        conn.close()

    if not row or not row["is_active"]:
        return None

    if not check_password_hash(row["password_hash"], password):
        return None

    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"] or "",
        "role": row["role"],
        "must_change_password": bool(row["must_change_password"]),
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def _sync_user_hospitals_in_tx(
    cursor: psycopg.Cursor[Any], user_id: int, hospital_codes: list[str] | None
) -> None:
    """Replaces user_hospitals rows for a user based on hospital codes (e.g. ['PT1', 'PT2'])."""
    if hospital_codes is None:
        return
    clean_codes = list(
        dict.fromkeys(c.strip().upper() for c in hospital_codes if c and c.strip())
    )
    cursor.execute("DELETE FROM public.user_hospitals WHERE user_id = %s", (user_id,))
    if not clean_codes:
        return
    cursor.execute(
        """
        SELECT id, code
        FROM public.hospitals
        WHERE UPPER(code) = ANY(%s)
        """,
        (clean_codes,),
    )
    for h_row in cursor.fetchall():
        cursor.execute(
            """
            INSERT INTO public.user_hospitals (user_id, hospital_id)
            VALUES (%s, %s)
            ON CONFLICT (user_id, hospital_id) DO NOTHING
            """,
            (user_id, h_row["id"]),
        )


def _fetch_user_hospitals_map(
    cursor: psycopg.Cursor[Any], user_ids: list[int]
) -> dict[int, list[dict[str, str]]]:
    """Batch-fetches hospital responsibilities for a list of user IDs."""
    if not user_ids:
        return {}
    cursor.execute(
        """
        SELECT uh.user_id, h.code, h.name_th, h.hospital_group
        FROM public.user_hospitals uh
        INNER JOIN public.hospitals h ON h.id = uh.hospital_id
        WHERE uh.user_id = ANY(%s)
        ORDER BY h.code ASC
        """,
        (user_ids,),
    )
    result: dict[int, list[dict[str, str]]] = {}
    for row in cursor.fetchall():
        result.setdefault(row["user_id"], []).append(
            {
                "code": row["code"],
                "name_th": row["name_th"],
                "hospital_group": row["hospital_group"],
            }
        )
    return result


def create_user(
    username: str,
    password: str,
    full_name: str,
    role: str,
    must_change_password: int | bool = True,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
) -> int:
    """Creates a new system user with hashed password."""
    ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    role = (role or "operator").strip().lower()

    if not uname:
        raise ValueError("Username must not be empty")
    if role not in ("admin", "operator", "audit"):
        raise ValueError("Role must be admin, operator, or audit")
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM public.system_users WHERE username = %s", (uname,))
        if cursor.fetchone():
            raise ValueError(f"Username '{uname}' already exists")

        pwd_hash = generate_password_hash(password)
        cursor.execute(
            """
            INSERT INTO public.system_users (
                username, password_hash, full_name, role,
                must_change_password, is_active
            )
            VALUES (%s, %s, %s, %s, %s, TRUE)
            RETURNING id
            """,
            (
                uname,
                pwd_hash,
                _clean_text(full_name),
                role,
                bool(must_change_password),
            ),
        )
        row = cursor.fetchone()
        user_id = row["id"] if row else 0
        if user_id and hospital_codes is not None:
            _sync_user_hospitals_in_tx(cursor, user_id, hospital_codes)
        conn.commit()
        return user_id
    finally:
        conn.close()


def get_user_by_id(user_id: int, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches user details by user ID."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            WHERE id = %s
            """,
            (user_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        user_dict = dict(row)
        hosp_map = _fetch_user_hospitals_map(cursor, [user_id])
        hospitals = hosp_map.get(user_id, [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict
    finally:
        conn.close()


def get_user_by_username(
    username: str, dsn: str | None = None
) -> dict[str, Any] | None:
    """Fetches user details by username."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            WHERE username = %s
            """,
            (username.strip().lower(),),
        )
        row = cursor.fetchone()
        if not row:
            return None
        user_dict = dict(row)
        hosp_map = _fetch_user_hospitals_map(cursor, [user_dict["id"]])
        hospitals = hosp_map.get(user_dict["id"], [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict
    finally:
        conn.close()


def get_all_users(dsn: str | None = None) -> list[dict[str, Any]]:
    """Returns list of all registered users."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, COALESCE(full_name, '') AS full_name, role,
                   must_change_password, is_active, created_at, updated_at
            FROM public.system_users
            ORDER BY id ASC
            """
        )
        users = [dict(r) for r in cursor.fetchall()]
        hosp_map = _fetch_user_hospitals_map(cursor, [u["id"] for u in users])
        for u in users:
            hospitals = hosp_map.get(u["id"], [])
            u["hospitals"] = hospitals
            u["hospital_codes"] = [h["code"] for h in hospitals]
        return users
    finally:
        conn.close()


def update_user_password(
    user_id: int,
    new_password: str,
    clear_must_change: bool = True,
    dsn: str | None = None,
) -> bool:
    """Updates password for a user and optionally clears must_change_password flag."""
    ensure_db_initialized(dsn)
    if len(new_password) < 8:
        raise ValueError("New password must be at least 8 characters long")

    pwd_hash = generate_password_hash(new_password)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.system_users
            SET password_hash = %s, must_change_password = %s
            WHERE id = %s
            """,
            (pwd_hash, not clear_must_change, user_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def update_user(
    user_id: int,
    full_name: str,
    role: str,
    is_active: int | bool,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
) -> bool:
    """Updates user full name, role, active status, and optional hospital responsibilities."""
    ensure_db_initialized(dsn)
    role = (role or "operator").strip().lower()
    if role not in ("admin", "operator", "audit"):
        raise ValueError("Role must be admin, operator, or audit")

    active_bool = bool(is_active)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if role != "admin" or not active_bool:
            cursor.execute(
                "SELECT id FROM public.system_users WHERE role = 'admin' AND is_active = TRUE AND id != %s",
                (user_id,),
            )
            other_admins = cursor.fetchall()
            cursor.execute("SELECT role FROM public.system_users WHERE id = %s", (user_id,))
            cur = cursor.fetchone()
            if cur and cur["role"] == "admin" and len(other_admins) == 0:
                raise ValueError("Cannot demote or deactivate the last Administrator")

        cursor.execute(
            """
            UPDATE public.system_users
            SET full_name = %s, role = %s, is_active = %s
            WHERE id = %s
            """,
            (_clean_text(full_name), role, active_bool, user_id),
        )
        affected = cursor.rowcount
        if affected > 0 and hospital_codes is not None:
            _sync_user_hospitals_in_tx(cursor, user_id, hospital_codes)
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def reset_user_password(
    user_id: int,
    temp_password: str,
    must_change_password: int | bool = True,
    dsn: str | None = None,
) -> bool:
    """Resets user password and sets must_change_password flag."""
    ensure_db_initialized(dsn)
    if len(temp_password) < 8:
        raise ValueError("Temporary password must be at least 8 characters long")

    pwd_hash = generate_password_hash(temp_password)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.system_users
            SET password_hash = %s, must_change_password = %s
            WHERE id = %s
            """,
            (pwd_hash, bool(must_change_password), user_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def delete_user(user_id: int, dsn: str | None = None) -> bool:
    """Deletes a user account, preventing deletion of the last admin."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT role FROM public.system_users WHERE id = %s", (user_id,))
        target = cursor.fetchone()
        if not target:
            return False

        if target["role"] == "admin":
            cursor.execute(
                "SELECT id FROM public.system_users WHERE role = 'admin' AND is_active = TRUE AND id != %s",
                (user_id,),
            )
            if len(cursor.fetchall()) == 0:
                raise ValueError("Cannot delete the last Administrator account")

        cursor.execute("DELETE FROM public.system_users WHERE id = %s", (user_id,))
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


# ==============================================================================
# User Sessions & Refresh Tokens Management
# ==============================================================================


def create_session(
    session_id: str,
    user_id: int,
    device_info: str,
    expires_at: str,
    dsn: str | None = None,
) -> None:
    """Inserts a new session into user_sessions (expires_at interpreted in UTC)."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            INSERT INTO public.user_sessions (id, user_id, device_info, created_at, expires_at, status)
            VALUES (
                %s::uuid,
                %s,
                %s,
                CURRENT_TIMESTAMP,
                GREATEST((%s::timestamp AT TIME ZONE 'UTC'), CURRENT_TIMESTAMP + INTERVAL '1 minute'),
                'active'
            )
            """,
            (sid, user_id, _clean_text(device_info), expires_at),
        )
        conn.commit()
    finally:
        conn.close()


def get_session(session_id: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches a session by UUID session ID."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute("SELECT * FROM public.user_sessions WHERE id = %s::uuid", (sid,))
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def revoke_session(session_id: str, dsn: str | None = None) -> bool:
    """Revokes a session and all its active refresh tokens."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            UPDATE public.user_sessions
            SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
            WHERE id = %s::uuid AND status = 'active'
            """,
            (sid,),
        )
        affected = cursor.rowcount
        cursor.execute(
            """
            UPDATE public.refresh_tokens
            SET revoked_at = CURRENT_TIMESTAMP
            WHERE session_id = %s::uuid AND revoked_at IS NULL
            """,
            (sid,),
        )
        conn.commit()
        return affected > 0
    finally:
        conn.close()


def save_refresh_token(
    session_id: str,
    token_hash: str,
    expires_at: str,
    dsn: str | None = None,
) -> int:
    """Inserts a new refresh token record."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        sid = _coerce_uuid_str(session_id)
        cursor.execute(
            """
            INSERT INTO public.refresh_tokens (session_id, token_hash, expires_at)
            VALUES (%s::uuid, %s, (%s::timestamp AT TIME ZONE 'UTC'))
            RETURNING id
            """,
            (sid, token_hash.lower(), expires_at),
        )
        row = cursor.fetchone()
        new_id = row["id"] if row else 0
        conn.commit()
        return new_id
    finally:
        conn.close()


def get_refresh_token(token_hash: str, dsn: str | None = None) -> dict[str, Any] | None:
    """Fetches a refresh token by its SHA-256 hash."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM public.refresh_tokens WHERE token_hash = %s",
            (token_hash.lower(),),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def revoke_refresh_token(
    token_id: int,
    replaced_by_token_id: int | None = None,
    dsn: str | None = None,
) -> bool:
    """Marks a refresh token as revoked, optionally linking to its replacement token."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.refresh_tokens
            SET revoked_at = CURRENT_TIMESTAMP, replaced_by_token_id = %s
            WHERE id = %s
            """,
            (replaced_by_token_id, token_id),
        )
        affected = cursor.rowcount
        conn.commit()
        return affected > 0
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Audit Logs (JSONB details + INET ip_address)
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
    dsn: str | None = None,
) -> int:
    """Records an audit log entry in PostgreSQL using JSONB details and INET ip_address."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()

        details_json: str | None = None
        if isinstance(details, (dict, list)):
            details_json = json.dumps(details, ensure_ascii=False)
        elif details is not None:
            text_val = _clean_text(details)
            if text_val is not None:
                try:
                    parsed = json.loads(text_val)
                    details_json = json.dumps(parsed, ensure_ascii=False)
                except Exception:
                    details_json = json.dumps({"message": text_val}, ensure_ascii=False)

        safe_uid = user_id
        if safe_uid is not None:
            cursor.execute("SELECT 1 FROM public.system_users WHERE id = %s", (safe_uid,))
            if not cursor.fetchone():
                safe_uid = None

        cursor.execute(
            """
            INSERT INTO public.audit_logs (
                "timestamp", user_id, username, role, action,
                target_type, target_id, details, ip_address, status
            )
            VALUES (
                CURRENT_TIMESTAMP, %s, %s, %s, %s,
                %s, %s, %s::jsonb, %s::inet, %s
            )
            RETURNING id
            """,
            (
                safe_uid,
                _clean_text(username),
                _clean_text(role),
                action.strip(),
                _clean_text(target_type),
                _clean_text(target_id),
                details_json,
                _safe_inet(ip_address),
                "failed" if status == "failed" else "success",
            ),
        )
        row = cursor.fetchone()
        new_id = row["id"] if row else 0
        conn.commit()
        return new_id
    finally:
        conn.close()


def get_audit_logs(
    page: int = 1,
    limit: int = 50,
    action: str | None = None,
    username: str | None = None,
    search: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    dsn: str | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Returns paginated audit logs with JSONB details serialized cleanly for API consumers."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        conditions: list[str] = []
        params: list[Any] = []

        if action:
            conditions.append("action = %s")
            params.append(action)

        if username:
            conditions.append("username = %s")
            params.append(username)

        if start_date:
            conditions.append('"timestamp" >= (%s || \' 00:00:00\')::timestamp AT TIME ZONE \'Asia/Bangkok\'')
            params.append(start_date)

        if end_date:
            conditions.append('"timestamp" <= (%s || \' 23:59:59\')::timestamp AT TIME ZONE \'Asia/Bangkok\'')
            params.append(end_date)

        if search:
            search_term = f"%{search.strip()}%"
            conditions.append(
                "(action ILIKE %s OR COALESCE(username, '') ILIKE %s "
                "OR COALESCE(target_type, '') ILIKE %s OR COALESCE(target_id, '') ILIKE %s "
                "OR COALESCE(details::text, '') ILIKE %s)"
            )
            params.extend([search_term] * 5)

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

        cursor.execute(f"SELECT COUNT(*) AS total FROM public.audit_logs {where_clause}", params)
        total_row = cursor.fetchone()
        total = total_row["total"] if total_row else 0

        offset = max(0, (page - 1) * limit)
        cursor.execute(
            f"""
            SELECT id,
                   "timestamp" AS timestamp,
                   user_id,
                   COALESCE(username, '') AS username,
                   COALESCE(role, '') AS role,
                   action,
                   COALESCE(target_type, '') AS target_type,
                   COALESCE(target_id, '') AS target_id,
                   COALESCE(details::text, '') AS details,
                   COALESCE(host(ip_address), '') AS ip_address,
                   status
            FROM public.audit_logs
            {where_clause}
            ORDER BY id DESC
            LIMIT %s OFFSET %s
            """,
            params + [limit, offset],
        )
        return [dict(row) for row in cursor.fetchall()], total
    finally:
        conn.close()


def get_audit_log_by_id(
    log_id: int,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    """Returns a single audit log event by ID, or None if not found."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id,
                   "timestamp" AS timestamp,
                   user_id,
                   COALESCE(username, '') AS username,
                   COALESCE(role, '') AS role,
                   action,
                   COALESCE(target_type, '') AS target_type,
                   COALESCE(target_id, '') AS target_id,
                   COALESCE(details::text, '') AS details,
                   COALESCE(host(ip_address), '') AS ip_address,
                   status
            FROM public.audit_logs
            WHERE id = %s
            """,
            (log_id,),
        )
        row = cursor.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def clear_audit_logs(
    older_than_days: int | None = None,
    dsn: str | None = None,
) -> int:
    """Clears audit logs, optionally older than a given number of days."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        if older_than_days is not None and older_than_days > 0:
            cursor.execute(
                """
                DELETE FROM public.audit_logs
                WHERE "timestamp" < NOW() - (%s * INTERVAL '1 day')
                """,
                (older_than_days,),
            )
        else:
            cursor.execute("DELETE FROM public.audit_logs")
        deleted = cursor.rowcount
        conn.commit()
        return deleted
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Sync History (UUID id + triggered_by_user_id FK)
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
    dsn: str | None = None,
) -> None:
    """Inserts or updates a sync job in PostgreSQL sync_history table (UUID PK)."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        job_uuid = _coerce_uuid_str(job_id)
        logs_str = "\n".join(logs) if isinstance(logs, list) else (logs or "")
        safe_actor = _clean_text(triggered_by)

        actor_user_id: int | None = None
        if safe_actor:
            cursor.execute(
                "SELECT id FROM public.system_users WHERE username = lower(%s)",
                (safe_actor,),
            )
            u_row = cursor.fetchone()
            if u_row:
                actor_user_id = u_row["id"]

        cursor.execute(
            """
            INSERT INTO public.sync_history (
                id, scope, source, status, records_count, message,
                triggered_by_user_id, triggered_by, started_at, finished_at, logs
            )
            VALUES (
                %s::uuid,
                %s,
                %s,
                %s,
                %s,
                %s,
                %s,
                %s,
                COALESCE((%s::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP),
                CASE
                    WHEN %s IS NOT NULL THEN GREATEST(
                        (%s::timestamp AT TIME ZONE 'Asia/Bangkok'),
                        COALESCE((%s::timestamp AT TIME ZONE 'Asia/Bangkok'), CURRENT_TIMESTAMP)
                    )
                    ELSE NULL
                END,
                %s
            )
            ON CONFLICT(id) DO UPDATE SET
                status = EXCLUDED.status,
                records_count = EXCLUDED.records_count,
                message = EXCLUDED.message,
                finished_at = CASE
                    WHEN EXCLUDED.finished_at IS NOT NULL THEN GREATEST(EXCLUDED.finished_at, public.sync_history.started_at)
                    ELSE public.sync_history.finished_at
                END,
                logs = EXCLUDED.logs
            """,
            (
                job_uuid,
                scope if scope in ("all", "paolo", "phyathai") else "all",
                source if source in ("manual", "auto") else "manual",
                status if status in ("running", "completed", "error", "cancelled") else "error",
                max(0, int(records_count or 0)),
                _clean_text(message),
                actor_user_id,
                safe_actor,
                started_at,
                finished_at,
                finished_at,
                started_at,
                _clean_text(logs_str),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def get_sync_history(
    limit: int = 30,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Fetches recent sync history ordered by started_at DESC."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id,
                   scope,
                   source,
                   status,
                   records_count,
                   COALESCE(message, '') AS message,
                   COALESCE(triggered_by, '') AS triggered_by,
                   started_at,
                   finished_at,
                   COALESCE(logs, '') AS logs
            FROM public.sync_history
            ORDER BY started_at DESC, id DESC
            LIMIT %s
            """,
            (limit,),
        )
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def clear_sync_history(dsn: str | None = None) -> int:
    """Clears all records in sync_history."""
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM public.sync_history")
        deleted = cursor.rowcount
        conn.commit()
        return deleted
    finally:
        conn.close()


# ----------------------------------------------------------------------
# Database Diagnostics / Stats
# ----------------------------------------------------------------------


def get_database_stats(dsn: str | None = None) -> dict[str, Any]:
    """Returns database record counts and PostgreSQL storage size."""
    effective_dsn = _resolve_dsn(dsn)
    conn = get_db_connection(effective_dsn)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) AS cnt FROM public.user_requests")
        requests_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.audit_logs")
        logs_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.sync_history")
        sync_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.system_users")
        users_count = cursor.fetchone()["cnt"]

        cursor.execute("SELECT pg_database_size(current_database()) AS size_bytes")
        size_row = cursor.fetchone()
        size_bytes = (
            int(size_row["size_bytes"])
            if size_row and size_row.get("size_bytes") is not None
            else 0
        )
    finally:
        conn.close()

    return {
        "requests_count": requests_count,
        "logs_count": logs_count,
        "sync_history_count": sync_count,
        "users_count": users_count,
        "db_size_bytes": size_bytes,
        "db_dsn": _mask_dsn(effective_dsn),
    }


def save_request_audit_trails(
    ref_no: str,
    trails: list[dict[str, Any]],
    dsn: str | None = None,
) -> int:
    """Replaces and saves portal Audit Trail rows for a given request ref_no."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref or not trails:
        return 0

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.user_requests WHERE ref_no = %s LIMIT 1",
            (clean_ref,),
        )
        req_row = cursor.fetchone()
        if not req_row:
            return 0
        request_id = req_row["id"]

        cursor.execute(
            "DELETE FROM public.request_audit_trails WHERE request_id = %s",
            (request_id,),
        )

        inserted = 0
        for idx, item in enumerate(trails, start=1):
            raw_json = item.get("raw_data", "")
            if not isinstance(raw_json, str):
                raw_json = json.dumps(raw_json, ensure_ascii=False)
            cursor.execute(
                """
                INSERT INTO public.request_audit_trails (
                    request_id, ref_no, seq, action_by, action,
                    status, comment, action_at, raw_data
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    request_id,
                    clean_ref,
                    int(item.get("seq") or idx),
                    _clean_text(item.get("action_by", "")),
                    _clean_text(item.get("action", "")),
                    _clean_text(item.get("status", "")),
                    _clean_text(item.get("comment", "")),
                    _clean_text(item.get("action_at", "")),
                    _clean_text(raw_json),
                ),
            )
            inserted += 1

        conn.commit()
        return inserted
    finally:
        conn.close()


def get_request_audit_trails(
    ref_no: str,
    dsn: str | None = None,
) -> list[dict[str, Any]]:
    """Fetches portal Audit Trail rows for a request ordered by seq ASC."""
    clean_ref = _clean_text(ref_no)
    if not clean_ref:
        return []

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, request_id, ref_no, seq, action_by, action,
                   status, comment, action_at, raw_data, synced_at
            FROM public.request_audit_trails
            WHERE ref_no = %s
            ORDER BY seq ASC, id ASC
            """,
            (clean_ref,),
        )
        rows = cursor.fetchall()
        results: list[dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            if d.get("synced_at") is not None:
                d["synced_at"] = str(d["synced_at"])
            results.append(d)
        return results
    finally:
        conn.close()
