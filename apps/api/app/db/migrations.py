"""Schema creation and idempotent DDL initialization under PostgreSQL advisory lock."""

from __future__ import annotations

from sqlalchemy import text

from .engine import (
    _INIT_DB_ADVISORY_LOCK_KEY,
    _initialized_dsns,
    get_session_context,
    to_sqlalchemy_async_url,
)
from .security import compute_citizen_id_hmac, encrypt_citizen_id


def apply_schema_ddl(*, include_trgm_guard: bool = True) -> list[str]:
    """Returns ordered, idempotent PostgreSQL DDL and master-seed statements."""
    statements: list[str] = []
    if include_trgm_guard:
        statements.append("__TRGM_GUARD__")

    statements.extend(
        [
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
            """,
            # 1. hospitals
            """
            CREATE TABLE IF NOT EXISTS public.hospitals (
                id              INTEGER GENERATED ALWAYS AS IDENTITY,
                code            TEXT NOT NULL,
                name_th         TEXT NOT NULL,
                name_en         TEXT,
                hospital_group  TEXT NOT NULL,
                name_patterns   TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
                ref_no_patterns TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_hospitals_updated_at
            BEFORE UPDATE ON public.hospitals
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            """
            ALTER TABLE public.hospitals
                ADD COLUMN IF NOT EXISTS name_patterns TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
                ADD COLUMN IF NOT EXISTS ref_no_patterns TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
            """,
            # 2. account_types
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_account_types_updated_at
            BEFORE UPDATE ON public.account_types
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 3. system_users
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_system_users_updated_at
            BEFORE UPDATE ON public.system_users
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 4. user_requests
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
                    status IN ('pending', 'completed')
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
            """,
            "ALTER TABLE public.user_requests ALTER COLUMN req_type SET DEFAULT 'ไม่ระบุ'",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS citizen_id TEXT",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_th TEXT",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_en TEXT",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_employee_id TEXT",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS proxy_parse_warning TEXT",
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS manually_edited_fields TEXT[] NOT NULL DEFAULT '{}'::TEXT[]",
            """
            ALTER TABLE public.user_requests
                ADD COLUMN IF NOT EXISTS auto_closed BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS auto_closed_at TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS auto_closed_reason TEXT
            """,
            """
            UPDATE public.user_requests
            SET status = 'pending'
            WHERE status = 'in_progress'
            """,
            """
            UPDATE public.user_requests
            SET status = 'completed',
                completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP)
            WHERE status IN ('rejected', 'cancelled')
            """,
            """
            ALTER TABLE public.user_requests
                DROP CONSTRAINT IF EXISTS chk_user_requests_status
            """,
            """
            ALTER TABLE public.user_requests
                ADD CONSTRAINT chk_user_requests_status
                CHECK (status IN ('pending', 'completed'))
            """,
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_updated_at
            BEFORE UPDATE ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 5. request_hospitals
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
            """,
            # 6. request_accounts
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_request_accounts_updated_at
            BEFORE UPDATE ON public.request_accounts
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 7. request_status_history + triggers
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
            """,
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_before_status
            BEFORE INSERT OR UPDATE OF status ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_handle_request_status_change()
            """,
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
            """,
            """
            CREATE OR REPLACE TRIGGER trg_user_requests_after_status_history
            AFTER INSERT OR UPDATE OF status ON public.user_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_log_request_status_history()
            """,
            # 8. user_sessions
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
            """,
            # 9. refresh_tokens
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
            """,
            # 10. audit_logs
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
                status       TEXT NOT NULL DEFAULT 'success',
                CONSTRAINT pk_audit_logs PRIMARY KEY (id),
                CONSTRAINT fk_audit_logs_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_audit_logs_status CHECK (status IN ('success', 'failed'))
            )
            """,
            "ALTER TABLE public.audit_logs DROP COLUMN IF EXISTS ip_address",
            # 11. sync_history + sync_job_logs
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
                CONSTRAINT chk_sync_history_status CHECK (status IN ('queued', 'running', 'completed', 'error', 'cancelled'))
            )
            """,
            """
            ALTER TABLE public.sync_history
                DROP CONSTRAINT IF EXISTS chk_sync_history_status
            """,
            """
            ALTER TABLE public.sync_history
                ADD CONSTRAINT chk_sync_history_status
                CHECK (status IN ('queued', 'running', 'completed', 'error', 'cancelled'))
            """,
            "ALTER TABLE public.sync_history ALTER COLUMN started_at DROP NOT NULL",
            """
            ALTER TABLE public.sync_history
                ADD COLUMN IF NOT EXISTS portal_username    TEXT,
                ADD COLUMN IF NOT EXISTS encrypted_password TEXT,
                ADD COLUMN IF NOT EXISTS queued_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                ADD COLUMN IF NOT EXISTS heartbeat_at       TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS worker_id          TEXT,
                ADD COLUMN IF NOT EXISTS cancel_requested   BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS step               TEXT,
                ADD COLUMN IF NOT EXISTS progress           INTEGER NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS log_total          INTEGER NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS result             JSONB,
                ADD COLUMN IF NOT EXISTS error              TEXT
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_history_single_running
                ON public.sync_history ((true))
                WHERE status = 'running'
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_history_auto_active
                ON public.sync_history (scope)
                WHERE source = 'auto' AND status IN ('queued', 'running')
            """,
            """
            CREATE INDEX IF NOT EXISTS ix_sync_history_queued
                ON public.sync_history (queued_at)
                WHERE status = 'queued'
            """,
            """
            CREATE TABLE IF NOT EXISTS public.sync_job_logs (
                job_id  UUID NOT NULL REFERENCES public.sync_history(id) ON DELETE CASCADE,
                seq     INTEGER NOT NULL,
                ts      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                line    TEXT NOT NULL,
                PRIMARY KEY (job_id, seq)
            )
            """,
            # 12. request_audit_trails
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
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_request_audit_trails_ref_no
            ON public.request_audit_trails (ref_no, seq)
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_request_audit_trails_request_id
            ON public.request_audit_trails (request_id, seq)
            """,
            # 13. user_hospitals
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
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_user_hospitals_hospital_user
            ON public.user_hospitals (hospital_id, user_id)
            """,
            # 14. request_assignees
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
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_request_assignees_user_request
            ON public.request_assignees (user_id, request_id)
            """,
            # 15. auto_sync_settings
            """
            CREATE TABLE IF NOT EXISTS public.auto_sync_settings (
                id                  INTEGER NOT NULL DEFAULT 1,
                enabled             BOOLEAN NOT NULL DEFAULT FALSE,
                scope               TEXT NOT NULL DEFAULT 'all',
                interval_minutes    INTEGER NOT NULL DEFAULT 60,
                portal_username     TEXT NOT NULL DEFAULT '',
                portal_password_enc TEXT,
                last_run_at         TIMESTAMPTZ,
                updated_by          INTEGER,
                updated_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_auto_sync_settings PRIMARY KEY (id),
                CONSTRAINT chk_auto_sync_settings_singleton CHECK (id = 1),
                CONSTRAINT chk_auto_sync_settings_scope CHECK (scope IN ('all', 'paolo', 'phyathai')),
                CONSTRAINT chk_auto_sync_settings_interval CHECK (interval_minutes >= 5 AND interval_minutes <= 1440),
                CONSTRAINT fk_auto_sync_settings_updated_by
                    FOREIGN KEY (updated_by) REFERENCES public.system_users(id) ON DELETE SET NULL
            )
            """,
            """
            CREATE OR REPLACE TRIGGER trg_auto_sync_settings_updated_at
            BEFORE UPDATE ON public.auto_sync_settings
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 16. log_retention_settings
            """
            CREATE TABLE IF NOT EXISTS public.log_retention_settings (
                id                      INTEGER NOT NULL DEFAULT 1,
                auto_clear_enabled      BOOLEAN NOT NULL DEFAULT TRUE,
                clear_interval_hours    INTEGER NOT NULL DEFAULT 24,
                audit_retention_days    INTEGER NOT NULL DEFAULT 90,
                audit_max_records       INTEGER NOT NULL DEFAULT 50000,
                sync_retention_days     INTEGER NOT NULL DEFAULT 30,
                sync_max_records        INTEGER NOT NULL DEFAULT 1000,
                session_retention_days  INTEGER NOT NULL DEFAULT 7,
                last_cleared_at         TIMESTAMPTZ,
                last_clear_summary      JSONB,
                updated_by              INTEGER,
                updated_at              TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_log_retention_settings PRIMARY KEY (id),
                CONSTRAINT chk_log_retention_settings_singleton CHECK (id = 1),
                CONSTRAINT chk_log_retention_clear_interval CHECK (clear_interval_hours >= 1 AND clear_interval_hours <= 168),
                CONSTRAINT chk_log_retention_audit_days CHECK (audit_retention_days >= 1 AND audit_retention_days <= 365),
                CONSTRAINT chk_log_retention_audit_max CHECK (audit_max_records >= 100 AND audit_max_records <= 500000),
                CONSTRAINT chk_log_retention_sync_days CHECK (sync_retention_days >= 1 AND sync_retention_days <= 365),
                CONSTRAINT chk_log_retention_sync_max CHECK (sync_max_records >= 50 AND sync_max_records <= 50000),
                CONSTRAINT chk_log_retention_session_days CHECK (session_retention_days >= 1 AND session_retention_days <= 90),
                CONSTRAINT fk_log_retention_settings_updated_by
                    FOREIGN KEY (updated_by) REFERENCES public.system_users(id) ON DELETE SET NULL
            )
            """,
            """
            CREATE OR REPLACE TRIGGER trg_log_retention_settings_updated_at
            BEFORE UPDATE ON public.log_retention_settings
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 17. urgent_requests
            """
            CREATE TABLE IF NOT EXISTS public.urgent_requests (
                id                    BIGINT GENERATED ALWAYS AS IDENTITY,
                urgent_code           TEXT NOT NULL,
                request_id            TEXT,
                req_type              TEXT NOT NULL DEFAULT 'ไม่ระบุ',
                name_th               TEXT,
                name_en               TEXT,
                employee_id           TEXT,
                employee_id_norm      TEXT,
                position              TEXT,
                department_affil      TEXT,
                division              TEXT,
                department            TEXT,
                provisioned_username  TEXT,
                provisioned_email     TEXT,
                additional_info       TEXT,
                status                TEXT NOT NULL DEFAULT 'pending',
                match_status          TEXT NOT NULL DEFAULT 'unmatched',
                matched_request_id    BIGINT,
                matched_at            TIMESTAMPTZ,
                matched_by            INTEGER,
                pdf_storage_key       TEXT,
                pdf_original_name     TEXT,
                pdf_size_bytes        BIGINT,
                pdf_sha256            CHAR(64),
                pdf_uploaded_at       TIMESTAMPTZ,
                password_ciphertext   BYTEA,
                password_key_version  TEXT,
                password_set_at       TIMESTAMPTZ,
                password_expires_at   TIMESTAMPTZ,
                password_purged_at    TIMESTAMPTZ,
                created_by            INTEGER,
                completed_by          INTEGER,
                completed_at          TIMESTAMPTZ,
                created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_urgent_requests PRIMARY KEY (id),
                CONSTRAINT uq_urgent_requests_code UNIQUE (urgent_code),
                CONSTRAINT fk_urgent_requests_matched_request
                    FOREIGN KEY (matched_request_id) REFERENCES public.user_requests(id) ON DELETE SET NULL,
                CONSTRAINT fk_urgent_requests_matched_by
                    FOREIGN KEY (matched_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT fk_urgent_requests_created_by
                    FOREIGN KEY (created_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT fk_urgent_requests_completed_by
                    FOREIGN KEY (completed_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_urgent_requests_code_not_blank CHECK (btrim(urgent_code) <> ''),
                CONSTRAINT chk_urgent_requests_req_type CHECK (
                    req_type IN ('ขอ Username', 'ขอ Reset Password', 'ขอเพิ่ม/เปลี่ยนสิทธิ์', 'ขอยกเลิกผู้ใช้', 'ไม่ระบุ')
                ),
                CONSTRAINT chk_urgent_requests_status CHECK (
                    status IN ('pending', 'in_progress', 'completed', 'cancelled')
                ),
                CONSTRAINT chk_urgent_requests_match_status CHECK (
                    match_status IN ('unmatched', 'needs_review', 'matched')
                ),
                CONSTRAINT chk_urgent_requests_pdf_size CHECK (
                    pdf_size_bytes IS NULL OR pdf_size_bytes >= 0
                ),
                CONSTRAINT chk_urgent_requests_pdf_sha256 CHECK (
                    pdf_sha256 IS NULL OR pdf_sha256 ~ '^[0-9a-f]{64}$'
                )
            )
            """,
            """
            CREATE OR REPLACE TRIGGER trg_urgent_requests_updated_at
            BEFORE UPDATE ON public.urgent_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            "ALTER TABLE public.urgent_requests ADD COLUMN IF NOT EXISTS request_id TEXT",
            "ALTER TABLE public.urgent_requests ADD COLUMN IF NOT EXISTS provisioned_email TEXT",
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_request_id_match
                ON public.urgent_requests (upper(btrim(request_id)))
                WHERE request_id IS NOT NULL AND btrim(request_id) <> ''
            """,
            # 18. urgent_request_hospitals
            """
            CREATE TABLE IF NOT EXISTS public.urgent_request_hospitals (
                id                 BIGINT GENERATED ALWAYS AS IDENTITY,
                urgent_request_id  BIGINT NOT NULL,
                hospital_id        INTEGER NOT NULL,
                raw_label          TEXT,
                created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_urgent_request_hospitals PRIMARY KEY (id),
                CONSTRAINT uq_urgent_request_hospitals_pair UNIQUE (urgent_request_id, hospital_id),
                CONSTRAINT fk_urgent_req_hospitals_urgent
                    FOREIGN KEY (urgent_request_id) REFERENCES public.urgent_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_urgent_req_hospitals_hospital
                    FOREIGN KEY (hospital_id) REFERENCES public.hospitals(id) ON DELETE RESTRICT
            )
            """,
            # 19. urgent_request_accounts
            """
            CREATE TABLE IF NOT EXISTS public.urgent_request_accounts (
                id                    BIGINT GENERATED ALWAYS AS IDENTITY,
                urgent_request_id     BIGINT NOT NULL,
                account_type_id       INTEGER NOT NULL,
                raw_value             TEXT NOT NULL DEFAULT 'Y',
                provisioned_username  TEXT,
                created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_urgent_request_accounts PRIMARY KEY (id),
                CONSTRAINT uq_urgent_request_accounts_pair UNIQUE (urgent_request_id, account_type_id),
                CONSTRAINT fk_urgent_req_accounts_urgent
                    FOREIGN KEY (urgent_request_id) REFERENCES public.urgent_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_urgent_req_accounts_account_type
                    FOREIGN KEY (account_type_id) REFERENCES public.account_types(id) ON DELETE RESTRICT
            )
            """,
            """
            CREATE OR REPLACE TRIGGER trg_urgent_request_accounts_updated_at
            BEFORE UPDATE ON public.urgent_request_accounts
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            # 20. urgent_request_assignees
            """
            CREATE TABLE IF NOT EXISTS public.urgent_request_assignees (
                id                 BIGINT GENERATED ALWAYS AS IDENTITY,
                urgent_request_id  BIGINT NOT NULL,
                user_id            INTEGER NOT NULL,
                assignment_source  TEXT NOT NULL DEFAULT 'manual',
                assigned_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_urgent_request_assignees PRIMARY KEY (id),
                CONSTRAINT uq_urgent_request_assignees_pair UNIQUE (urgent_request_id, user_id),
                CONSTRAINT fk_urgent_req_assignees_urgent
                    FOREIGN KEY (urgent_request_id) REFERENCES public.urgent_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_urgent_req_assignees_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE CASCADE,
                CONSTRAINT chk_urgent_req_assignees_source
                    CHECK (assignment_source IN ('auto', 'manual'))
            )
            """,
            # 21. urgent_match_links
            """
            CREATE TABLE IF NOT EXISTS public.urgent_match_links (
                id                 BIGINT GENERATED ALWAYS AS IDENTITY,
                urgent_request_id  BIGINT NOT NULL,
                request_id         BIGINT NOT NULL,
                link_status        TEXT NOT NULL,
                match_reason       TEXT,
                match_score        SMALLINT NOT NULL DEFAULT 0,
                decided_by         INTEGER,
                decided_at         TIMESTAMPTZ,
                created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_urgent_match_links PRIMARY KEY (id),
                CONSTRAINT uq_urgent_match_links_pair UNIQUE (urgent_request_id, request_id),
                CONSTRAINT fk_urgent_match_links_urgent
                    FOREIGN KEY (urgent_request_id) REFERENCES public.urgent_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_urgent_match_links_request
                    FOREIGN KEY (request_id) REFERENCES public.user_requests(id) ON DELETE CASCADE,
                CONSTRAINT fk_urgent_match_links_decided_by
                    FOREIGN KEY (decided_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_urgent_match_links_status
                    CHECK (link_status IN ('suggested', 'confirmed', 'rejected', 'unlinked'))
            )
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_urgent_match_confirmed_request
                ON public.urgent_match_links (request_id)
                WHERE link_status = 'confirmed'
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_urgent_match_confirmed_urgent
                ON public.urgent_match_links (urgent_request_id)
                WHERE link_status = 'confirmed'
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_status_created_at
                ON public.urgent_requests (status, created_at DESC)
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_emp_match
                ON public.urgent_requests (employee_id_norm, req_type)
                WHERE match_status <> 'matched' AND employee_id_norm IS NOT NULL
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_pw_expires
                ON public.urgent_requests (password_expires_at)
                WHERE password_ciphertext IS NOT NULL
            """,
            # 22. sync_patterns
            """
            CREATE TABLE IF NOT EXISTS public.sync_patterns (
                id              INTEGER GENERATED ALWAYS AS IDENTITY,
                pattern_type    TEXT NOT NULL,
                pattern_value   TEXT NOT NULL,
                match_mode      TEXT NOT NULL,
                target_value    TEXT,
                description     TEXT,
                sort_order      INTEGER NOT NULL DEFAULT 0,
                is_active       BOOLEAN NOT NULL DEFAULT TRUE,
                updated_by      INTEGER,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT pk_sync_patterns PRIMARY KEY (id),
                CONSTRAINT fk_sync_patterns_updated_by
                    FOREIGN KEY (updated_by) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_sync_patterns_type CHECK (
                    pattern_type IN (
                        'ref_no_allow',
                        'ref_no_extract',
                        'block_marker',
                        'request_type',
                        'infra_system',
                        'hospital_checkbox_prefix',
                        'thai_name_prefix',
                        'html_stop_word',
                        'hospital_name_prefix',
                        'adscript_multisite_prefix'
                    )
                ),
                CONSTRAINT chk_sync_patterns_mode CHECK (
                    match_mode IN ('prefix', 'contains', 'exact', 'regex')
                ),
                CONSTRAINT chk_sync_patterns_value_not_blank CHECK (btrim(pattern_value) <> ''),
                CONSTRAINT chk_sync_patterns_sort_order CHECK (sort_order >= 0)
            )
            """,
            """
            CREATE OR REPLACE TRIGGER trg_sync_patterns_updated_at
            BEFORE UPDATE ON public.sync_patterns
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_patterns_key
                ON public.sync_patterns (pattern_type, lower(pattern_value), match_mode, COALESCE(target_value, ''))
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_sync_patterns_active_order
                ON public.sync_patterns (pattern_type, sort_order ASC, id ASC)
                WHERE is_active = TRUE
            """,
            # Master seeds
            """
            INSERT INTO public.account_types (code, name_th, name_en, sort_order)
            VALUES
                ('AD',          'Domain Phyathai (AD)', 'Active Directory Domain',  10),
                ('EMAIL',       'E-mail (มีค่าใช้จ่าย)',    'Email Account',            20),
                ('EXT_WEB_APP', 'External Web App',     'External Web Application', 30),
                ('INTERNET',    'Internet',             'Internet Access',          40),
                ('VPN',         'VPN (เฉพาะรังสีแพทย์)',  'VPN (Radiologist Only)',   50)
            ON CONFLICT (code) DO NOTHING
            """,
            # Indexes
            "CREATE INDEX IF NOT EXISTS idx_user_requests_status_created_at ON public.user_requests (status, created_at DESC)",
            "CREATE INDEX IF NOT EXISTS idx_user_requests_status_created_id ON public.user_requests (status, created_at DESC, id DESC)",
            "CREATE INDEX IF NOT EXISTS idx_user_requests_open_pending ON public.user_requests (status) WHERE status = 'pending'",
            "CREATE INDEX IF NOT EXISTS idx_user_requests_citizen_hash ON public.user_requests (citizen_id_hash) WHERE citizen_id_hash IS NOT NULL",
            "CREATE INDEX IF NOT EXISTS idx_user_requests_employee_id ON public.user_requests (employee_id) WHERE employee_id IS NOT NULL",
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp_id ON public.audit_logs ("timestamp" DESC, id DESC)',
            "CREATE INDEX IF NOT EXISTS idx_sync_history_started_at ON public.sync_history (started_at DESC)",
        ]
    )
    return statements


_DEFAULT_HOSPITAL_PATTERNS: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    ("PT1", ("พญาไท 1", "พญาไท1"), ("ITUPYT1",)),
    ("PT2", ("พญาไท 2", "พญาไท2"), ("ITUPYT2",)),
    ("PT3", ("พญาไท 3", "พญาไท3"), ("ITUPYT3",)),
    ("PTS", ("พญาไท ศรีราชา",), ("ITUPYTS",)),
    ("PTN", ("พญาไท นวมินทร์",), ("ITUPYTN",)),
    ("PTW", ("พญาไท บ่อวิน",), ("ITUPTW",)),
    ("PTP", ("พญาไท พหลโยธิน", "เปาโล พหลโยธิน"), ("ITUPTP", "ITUPLP")),
    ("PLC", ("เปาโล โชคชัยสี่", "เปาโล โชคชัย 4"), ("ITUPLC",)),
    ("PLS", ("เปาโล สมุทรปราการ",), ("ITUPLS",)),
    ("PLR", ("เปาโล รังสิต",), ("ITUPLR",)),
    ("PLK", ("เปาโล เกษตร",), ("ITUPLK",)),
    ("PLD", ("เปาโล พระประแดง",), ("ITUPLD",)),
)

# (pattern_type, pattern_value, match_mode, target_value, description, sort_order)
_DEFAULT_SYNC_PATTERNS: tuple[tuple[str, str, str, str | None, str, int], ...] = (
    # ref_no_allow
    ("ref_no_allow", "ITU", "prefix", None, "อนุญาตเฉพาะเอกสารที่ Ref No ขึ้นต้นด้วย ITU", 10),
    # ref_no_extract
    (
        "ref_no_extract",
        r"[A-Za-z]{3,8}-\d{2}-\d{4,8}",
        "regex",
        None,
        "รูปแบบมาตรฐานของ Ref No ในตารางพอร์ทัลและเอกสาร HTML",
        10,
    ),
    # block_marker
    (
        "block_marker",
        "just a moment",
        "contains",
        None,
        "Cloudflare challenge page",
        10,
    ),
    (
        "block_marker",
        "attention required",
        "contains",
        None,
        "Cloudflare block page",
        20,
    ),
    (
        "block_marker",
        "cf-challenge",
        "contains",
        None,
        "Cloudflare challenge marker",
        30,
    ),
    (
        "block_marker",
        "cf-browser-verification",
        "contains",
        None,
        "Cloudflare browser check",
        40,
    ),
    (
        "block_marker",
        "error 1015",
        "contains",
        None,
        "Cloudflare rate-limit error 1015",
        50,
    ),
    (
        "block_marker",
        "access denied",
        "contains",
        None,
        "Portal access denied page",
        60,
    ),
    # request_type (contains for JsonForm / control labels)
    ("request_type", "reset", "contains", "ขอ Reset Password", "คำขอรีเซ็ตรหัสผ่าน", 10),
    ("request_type", "username", "contains", "ขอ Username", "คำขอ Username ใหม่", 20),
    ("request_type", "เพิ่มสิทธิ์", "contains", "ขอเพิ่ม/เปลี่ยนสิทธิ์", "คำขอเพิ่มสิทธิ์", 30),
    ("request_type", "เปลี่ยนสิทธิ์", "contains", "ขอเพิ่ม/เปลี่ยนสิทธิ์", "คำขอเปลี่ยนสิทธิ์", 40),
    ("request_type", "ขอสิทธิ์", "contains", "ขอเพิ่ม/เปลี่ยนสิทธิ์", "คำขอสิทธิ์เพิ่มเติม", 50),
    ("request_type", "ยกเลิก", "contains", "ขอยกเลิกผู้ใช้", "คำขอยกเลิกผู้ใช้", 60),
    ("request_type", "ลบ", "contains", "ขอยกเลิกผู้ใช้", "คำขอลบผู้ใช้", 70),
    # request_type (regex for printable HTML checkmark text fallback)
    (
        "request_type",
        r"ขอ\s*Username",
        "regex",
        "ขอ Username",
        "HTML fallback: ขอ Username",
        100,
    ),
    (
        "request_type",
        r"\bUsername\b",
        "regex",
        "ขอ Username",
        "HTML fallback: Username",
        110,
    ),
    (
        "request_type",
        r"ขอ\s*Reset\s*Password",
        "regex",
        "ขอ Reset Password",
        "HTML fallback: ขอ Reset Password",
        120,
    ),
    (
        "request_type",
        r"Reset\s*Password",
        "regex",
        "ขอ Reset Password",
        "HTML fallback: Reset Password",
        130,
    ),
    (
        "request_type",
        r"ขอ(?:สิทธิ์)?เพิ่ม(?:เติม)?(?:/เปลี่ยนสิทธิ์)?",
        "regex",
        "ขอเพิ่ม/เปลี่ยนสิทธิ์",
        "HTML fallback: ขอเพิ่ม/เปลี่ยนสิทธิ์",
        140,
    ),
    (
        "request_type",
        r"เพิ่มสิทธิ์",
        "regex",
        "ขอเพิ่ม/เปลี่ยนสิทธิ์",
        "HTML fallback: เพิ่มสิทธิ์",
        150,
    ),
    (
        "request_type",
        r"ขอยกเลิก(?:ผู้ใช้|สิทธิ์)?",
        "regex",
        "ขอยกเลิกผู้ใช้",
        "HTML fallback: ขอยกเลิกผู้ใช้/สิทธิ์",
        160,
    ),
    (
        "request_type",
        r"ยกเลิกการใช้งาน",
        "regex",
        "ขอยกเลิกผู้ใช้",
        "HTML fallback: ยกเลิกการใช้งาน",
        170,
    ),
    (
        "request_type",
        r"ยกเลิกผู้ใช้",
        "regex",
        "ขอยกเลิกผู้ใช้",
        "HTML fallback: ยกเลิกผู้ใช้",
        180,
    ),
    # infra_system
    ("infra_system", "AD", "contains", "Domain Phyathai (AD)", "Active Directory", 10),
    (
        "infra_system",
        "Domain",
        "contains",
        "Domain Phyathai (AD)",
        "Domain account",
        20,
    ),
    ("infra_system", "Internet", "contains", "Internet", "Internet access", 30),
    (
        "infra_system",
        "E-mail",
        "contains",
        "E-mail (มีค่าใช้จ่าย)",
        "E-mail (hyphenated)",
        40,
    ),
    ("infra_system", "Email", "contains", "E-mail (มีค่าใช้จ่าย)", "Email", 50),
    (
        "infra_system",
        "External",
        "contains",
        "External Web App",
        "External Web App",
        60,
    ),
    ("infra_system", "Web", "contains", "External Web App", "Web App", 70),
    ("infra_system", "VPN", "contains", "VPN (เฉพาะรังสีแพทย์)", "VPN", 80),
    # hospital_checkbox_prefix
    (
        "hospital_checkbox_prefix",
        "checkbox-Hospital",
        "prefix",
        None,
        "คำนำหน้าชื่อ checkbox โรงพยาบาลใน JsonForm",
        10,
    ),
    # thai_name_prefix (นางสาว before นาง for greedy regex alternation)
    ("thai_name_prefix", "นาย", "prefix", None, "คำนำหน้าชื่อไทย", 10),
    ("thai_name_prefix", "นางสาว", "prefix", None, "คำนำหน้าชื่อไทย", 20),
    ("thai_name_prefix", "นาง", "prefix", None, "คำนำหน้าชื่อไทย", 30),
    ("thai_name_prefix", "นพ.", "prefix", None, "คำนำหน้าชื่อไทย", 40),
    ("thai_name_prefix", "พญ.", "prefix", None, "คำนำหน้าชื่อไทย", 50),
    ("thai_name_prefix", "ดร.", "prefix", None, "คำนำหน้าชื่อไทย", 60),
    ("thai_name_prefix", "ทพ.", "prefix", None, "คำนำหน้าชื่อไทย", 70),
    ("thai_name_prefix", "ทพญ.", "prefix", None, "คำนำหน้าชื่อไทย", 80),
    ("thai_name_prefix", "ภก.", "prefix", None, "คำนำหน้าชื่อไทย", 90),
    ("thai_name_prefix", "ภญ.", "prefix", None, "คำนำหน้าชื่อไทย", 100),
    # html_stop_word - general
    ("html_stop_word", "ฝ่าย", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 10),
    ("html_stop_word", "แผนก", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 20),
    ("html_stop_word", "สังกัด", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 30),
    ("html_stop_word", "ตำแหน่ง", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 40),
    (
        "html_stop_word",
        "เบอร์โทร",
        "contains",
        "general",
        "หยุดตัดข้อความฟิลด์ HTML ทั่วไป",
        50,
    ),
    ("html_stop_word", "E-mail", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 60),
    ("html_stop_word", "Email", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 70),
    (
        "html_stop_word",
        "Code แผนก",
        "contains",
        "general",
        "หยุดตัดข้อความฟิลด์ HTML ทั่วไป",
        80,
    ),
    (
        "html_stop_word",
        "ระบุผู้อนุมัติ",
        "contains",
        "general",
        "หยุดตัดข้อความฟิลด์ HTML ทั่วไป",
        90,
    ),
    (
        "html_stop_word",
        "Domain",
        "contains",
        "general",
        "หยุดตัดข้อความฟิลด์ HTML ทั่วไป",
        100,
    ),
    (
        "html_stop_word",
        "Internet",
        "contains",
        "general",
        "หยุดตัดข้อความฟิลด์ HTML ทั่วไป",
        110,
    ),
    ("html_stop_word", "VPN", "contains", "general", "หยุดตัดข้อความฟิลด์ HTML ทั่วไป", 120),
    # html_stop_word - name_th
    ("html_stop_word", "รหัสพนักงาน", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 10),
    ("html_stop_word", "Emp", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 20),
    ("html_stop_word", "ตำแหน่ง", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 30),
    ("html_stop_word", "เลขที่บัตร", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 40),
    ("html_stop_word", "Citizen", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 50),
    ("html_stop_word", "Name", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 60),
    ("html_stop_word", "สังกัด", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 70),
    ("html_stop_word", "ฝ่าย", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 80),
    ("html_stop_word", "แผนก", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 90),
    ("html_stop_word", "E-mail", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 100),
    ("html_stop_word", "Email", "contains", "name_th", "หยุดตัดข้อความชื่อภาษาไทย", 110),
    (
        "html_stop_word",
        "เลือกโรงพยาบาล",
        "contains",
        "name_th",
        "หยุดตัดข้อความชื่อภาษาไทย",
        120,
    ),
    # html_stop_word - name_en
    ("html_stop_word", "Emp", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 10),
    ("html_stop_word", "Position", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 20),
    ("html_stop_word", "Citizen", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 30),
    (
        "html_stop_word",
        "Department",
        "contains",
        "name_en",
        "หยุดตัดข้อความชื่อภาษาอังกฤษ",
        40,
    ),
    ("html_stop_word", "Division", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 50),
    ("html_stop_word", "Ref", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 60),
    ("html_stop_word", "Hospital", "contains", "name_en", "หยุดตัดข้อความชื่อภาษาอังกฤษ", 70),
    # hospital_name_prefix
    (
        "hospital_name_prefix",
        "โรงพยาบาล",
        "prefix",
        None,
        "คำนำหน้าชื่อโรงพยาบาลแบบเต็ม",
        10,
    ),
    ("hospital_name_prefix", "รพ.", "prefix", None, "คำนำหน้าชื่อโรงพยาบาลแบบย่อ", 20),
    # adscript_multisite_prefix
    (
        "adscript_multisite_prefix",
        "ITUPPCL",
        "prefix",
        "PPG",
        "รหัสคำขอหลายโรงพยาบาล (PPG)",
        10,
    ),
)


async def _seed_initial_admin(dsn: str) -> None:
    from .users import seed_initial_admin

    await seed_initial_admin(dsn=dsn)


async def _init_db_locked(dsn: str) -> None:
    """Executes schema initialization under advisory lock using SQLAlchemy AsyncSession."""
    target_url = to_sqlalchemy_async_url(dsn)
    async with get_session_context(target_url) as session:
        await session.execute(
            text("SELECT pg_advisory_xact_lock(:lock_key)"),
            {"lock_key": _INIT_DB_ADVISORY_LOCK_KEY},
        )

        for stmt in apply_schema_ddl(include_trgm_guard=True):
            if stmt == "__TRGM_GUARD__":
                res = await session.execute(
                    text("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")
                )
                if not res.fetchone():
                    await session.execute(text("SAVEPOINT sp_trgm"))
                    try:
                        await session.execute(
                            text("CREATE EXTENSION IF NOT EXISTS pg_trgm")
                        )
                        await session.execute(text("RELEASE SAVEPOINT sp_trgm"))
                    except Exception:
                        await session.execute(text("ROLLBACK TO SAVEPOINT sp_trgm"))
            else:
                await session.execute(text(stmt))

        # Migrate legacy hospital codes before seeding
        for old_code, new_code in (
            ("PY1", "PT1"),
            ("PY2", "PT2"),
            ("PY3", "PT3"),
            ("PYN", "PTN"),
            ("PYS", "PTS"),
            ("PLP", "PLD"),
        ):
            await session.execute(
                text(
                    """
                    UPDATE public.hospitals
                    SET code = :new_code
                    WHERE code = :old_code
                      AND NOT EXISTS (SELECT 1 FROM public.hospitals WHERE code = :new_code)
                    """
                ),
                {"new_code": new_code, "old_code": old_code},
            )

        await session.execute(
            text(
                """
                UPDATE public.hospitals
                SET is_active = FALSE
                WHERE code = 'PPG'
                  AND is_active = TRUE
                """
            )
        )

        cnt_res = await session.execute(
            text("SELECT COUNT(*) AS cnt FROM public.hospitals")
        )
        hospitals_count_row = cnt_res.mappings().fetchone()
        if not hospitals_count_row or int(hospitals_count_row["cnt"]) == 0:
            await session.execute(
                text(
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
                    ON CONFLICT (code) DO NOTHING
                    """
                )
            )

        await session.execute(
            text(
                """
                SELECT setval(
                    pg_get_serial_sequence('public.hospitals', 'id'),
                    GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.hospitals), 1),
                    TRUE
                )
                """
            )
        )

        # Idempotent seed for hospitals name_patterns / ref_no_patterns (only when empty)
        for code, name_pats, ref_pats in _DEFAULT_HOSPITAL_PATTERNS:
            await session.execute(
                text(
                    """
                    UPDATE public.hospitals
                    SET name_patterns = CASE
                            WHEN cardinality(COALESCE(name_patterns, '{}'::TEXT[])) = 0
                            THEN CAST(:name_patterns AS TEXT[])
                            ELSE name_patterns
                        END,
                        ref_no_patterns = CASE
                            WHEN cardinality(COALESCE(ref_no_patterns, '{}'::TEXT[])) = 0
                            THEN CAST(:ref_no_patterns AS TEXT[])
                            ELSE ref_no_patterns
                        END
                    WHERE code = :code
                      AND (
                          cardinality(COALESCE(name_patterns, '{}'::TEXT[])) = 0
                          OR cardinality(COALESCE(ref_no_patterns, '{}'::TEXT[])) = 0
                      )
                    """
                ),
                {
                    "code": code,
                    "name_patterns": list(name_pats),
                    "ref_no_patterns": list(ref_pats),
                },
            )

        # Idempotent seed for sync_patterns (only when table is empty)
        sp_cnt_res = await session.execute(
            text("SELECT COUNT(*) AS cnt FROM public.sync_patterns")
        )
        sp_cnt_row = sp_cnt_res.mappings().fetchone()
        if not sp_cnt_row or int(sp_cnt_row["cnt"]) == 0:
            for (
                pattern_type,
                pattern_value,
                match_mode,
                target_value,
                description,
                sort_order,
            ) in _DEFAULT_SYNC_PATTERNS:
                await session.execute(
                    text(
                        """
                        INSERT INTO public.sync_patterns (
                            pattern_type, pattern_value, match_mode,
                            target_value, description, sort_order, is_active
                        )
                        VALUES (
                            :pattern_type, :pattern_value, :match_mode,
                            :target_value, :description, :sort_order, TRUE
                        )
                        ON CONFLICT (pattern_type, lower(pattern_value), match_mode, COALESCE(target_value, ''))
                        DO NOTHING
                        """
                    ),
                    {
                        "pattern_type": pattern_type,
                        "pattern_value": pattern_value,
                        "match_mode": match_mode,
                        "target_value": target_value,
                        "description": description,
                        "sort_order": sort_order,
                    },
                )

        # Encrypt any legacy plaintext citizen_id rows in-place
        legacy_res = await session.execute(
            text(
                """
                SELECT id, citizen_id, citizen_id_hash, citizen_id_last4
                FROM public.user_requests
                WHERE citizen_id IS NOT NULL
                  AND citizen_id <> ''
                  AND citizen_id NOT LIKE 'gAAAAA%'
                """
            )
        )
        for legacy_row in legacy_res.mappings().fetchall():
            legacy_raw = legacy_row["citizen_id"]
            encrypted_cid = (
                None if "•" in legacy_raw else encrypt_citizen_id(legacy_raw)
            )
            cid_hash = legacy_row["citizen_id_hash"]
            cid_last4 = legacy_row["citizen_id_last4"]
            if not cid_hash:
                cid_hash, cid_last4 = compute_citizen_id_hmac(legacy_raw)
            await session.execute(
                text(
                    """
                    UPDATE public.user_requests
                    SET citizen_id = :citizen_id,
                        citizen_id_hash = :cid_hash,
                        citizen_id_last4 = :cid_last4
                    WHERE id = :row_id
                    """
                ),
                {
                    "citizen_id": encrypted_cid,
                    "cid_hash": cid_hash,
                    "cid_last4": cid_last4,
                    "row_id": legacy_row["id"],
                },
            )

        await session.commit()

    await _seed_initial_admin(dsn=target_url)
    _initialized_dsns.add(target_url)
