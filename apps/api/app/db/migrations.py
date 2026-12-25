"""Schema creation and migrations, executed under advisory lock."""

from .connection import _INIT_DB_ADVISORY_LOCK_KEY, _initialized_dsns, get_db_connection
from .security import compute_citizen_id_hmac, encrypt_citizen_id


def _seed_initial_admin(dsn: str) -> None:
    from .users import seed_initial_admin

    seed_initial_admin(dsn=dsn)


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
        cursor.execute(
            """
            ALTER TABLE public.hospitals
                ADD COLUMN IF NOT EXISTS name_patterns TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
                ADD COLUMN IF NOT EXISTS ref_no_patterns TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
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
            "ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS manually_edited_fields TEXT[] NOT NULL DEFAULT '{}'::TEXT[]"
        )
        cursor.execute(
            """
            ALTER TABLE public.user_requests
                ADD COLUMN IF NOT EXISTS auto_closed BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS auto_closed_at TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS auto_closed_reason TEXT
            """
        )
        cursor.execute(
            """
            UPDATE public.user_requests
            SET status = 'pending'
            WHERE status = 'in_progress'
            """
        )
        cursor.execute(
            """
            UPDATE public.user_requests
            SET status = 'completed',
                completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP)
            WHERE status IN ('rejected', 'cancelled')
            """
        )
        cursor.execute(
            """
            ALTER TABLE public.user_requests
                DROP CONSTRAINT IF EXISTS chk_user_requests_status
            """
        )
        cursor.execute(
            """
            ALTER TABLE public.user_requests
                ADD CONSTRAINT chk_user_requests_status
                CHECK (status IN ('pending', 'completed'))
            """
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
                status       TEXT NOT NULL DEFAULT 'success',
                CONSTRAINT pk_audit_logs PRIMARY KEY (id),
                CONSTRAINT fk_audit_logs_user
                    FOREIGN KEY (user_id) REFERENCES public.system_users(id) ON DELETE SET NULL,
                CONSTRAINT chk_audit_logs_status CHECK (status IN ('success', 'failed'))
            )
            """
        )
        cursor.execute("ALTER TABLE public.audit_logs DROP COLUMN IF EXISTS ip_address")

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
                CONSTRAINT chk_sync_history_status CHECK (status IN ('queued', 'running', 'completed', 'error', 'cancelled'))
            )
            """
        )

        # Durable sync queue extensions on sync_history + live log table
        cursor.execute(
            """
            ALTER TABLE public.sync_history
                DROP CONSTRAINT IF EXISTS chk_sync_history_status
            """
        )
        cursor.execute(
            """
            ALTER TABLE public.sync_history
                ADD CONSTRAINT chk_sync_history_status
                CHECK (status IN ('queued', 'running', 'completed', 'error', 'cancelled'))
            """
        )
        cursor.execute(
            "ALTER TABLE public.sync_history ALTER COLUMN started_at DROP NOT NULL"
        )
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_history_single_running
                ON public.sync_history ((true))
                WHERE status = 'running'
            """
        )
        cursor.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_history_auto_active
                ON public.sync_history (scope)
                WHERE source = 'auto' AND status IN ('queued', 'running')
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS ix_sync_history_queued
                ON public.sync_history (queued_at)
                WHERE status = 'queued'
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS public.sync_job_logs (
                job_id  UUID NOT NULL REFERENCES public.sync_history(id) ON DELETE CASCADE,
                seq     INTEGER NOT NULL,
                ts      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                line    TEXT NOT NULL,
                PRIMARY KEY (job_id, seq)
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

        # 15. auto_sync_settings (singleton schedule & encrypted portal credentials)
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_auto_sync_settings_updated_at
            BEFORE UPDATE ON public.auto_sync_settings
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 16. log_retention_settings (singleton retention limits & auto-cleanup schedule)
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_log_retention_settings_updated_at
            BEFORE UPDATE ON public.log_retention_settings
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 17. urgent_requests
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_urgent_requests_updated_at
            BEFORE UPDATE ON public.urgent_requests
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )
        cursor.execute(
            "ALTER TABLE public.urgent_requests ADD COLUMN IF NOT EXISTS request_id TEXT"
        )
        cursor.execute(
            "ALTER TABLE public.urgent_requests ADD COLUMN IF NOT EXISTS provisioned_email TEXT"
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_request_id_match
                ON public.urgent_requests (upper(btrim(request_id)))
                WHERE request_id IS NOT NULL AND btrim(request_id) <> ''
            """
        )

        # 18. urgent_request_hospitals
        cursor.execute(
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
            """
        )

        # 19. urgent_request_accounts
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE OR REPLACE TRIGGER trg_urgent_request_accounts_updated_at
            BEFORE UPDATE ON public.urgent_request_accounts
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_set_updated_at()
            """
        )

        # 20. urgent_request_assignees
        cursor.execute(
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
            """
        )

        # 21. urgent_match_links (post-sync match candidates / confirmed / rejected / unlinked)
        cursor.execute(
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
            """
        )
        cursor.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_urgent_match_confirmed_request
                ON public.urgent_match_links (request_id)
                WHERE link_status = 'confirmed'
            """
        )
        cursor.execute(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS uq_urgent_match_confirmed_urgent
                ON public.urgent_match_links (urgent_request_id)
                WHERE link_status = 'confirmed'
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_status_created_at
                ON public.urgent_requests (status, created_at DESC)
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_emp_match
                ON public.urgent_requests (employee_id_norm, req_type)
                WHERE match_status <> 'matched' AND employee_id_norm IS NOT NULL
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_urgent_requests_pw_expires
                ON public.urgent_requests (password_expires_at)
                WHERE password_ciphertext IS NOT NULL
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

        cursor.execute("SELECT COUNT(*) AS cnt FROM public.hospitals")
        hospitals_count_row = cursor.fetchone()
        if not hospitals_count_row or int(hospitals_count_row["cnt"]) == 0:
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
                ON CONFLICT (code) DO NOTHING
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
            "CREATE INDEX IF NOT EXISTS idx_user_requests_open_pending ON public.user_requests (status) WHERE status = 'pending'"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_citizen_hash ON public.user_requests (citizen_id_hash) WHERE citizen_id_hash IS NOT NULL"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_user_requests_employee_id ON public.user_requests (employee_id) WHERE employee_id IS NOT NULL"
        )
        cursor.execute(
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp_id ON public.audit_logs ("timestamp" DESC, id DESC)'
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

    _seed_initial_admin(dsn=dsn)
    _initialized_dsns.add(dsn)
