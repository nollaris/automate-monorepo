"""
Database Module for User Request Forms (PostgreSQL 18 normalized schema v2).
Uses PostgreSQL (psycopg v3) for persistent storage with:
- Normalized master & junction tables: hospitals, account_types, request_hospitals, request_accounts
- Request closure audit & status transition history: completed_by, completed_at, request_status_history
- PDPA-compliant citizen ID storage: Fernet-encrypted citizen_id + HMAC-SHA256 hash (derived from SECRET_KEY) + last 4 digits
- Strict types: TIMESTAMPTZ, BOOLEAN, UUID, JSONB, INET
"""

from .config import (  # noqa: F401
    ADMIN_PASSWORD,
    ADMIN_USERNAME,
    DATABASE_URL,
    SECRET_KEY,
    load_env,
)
from .db.audit import (  # noqa: F401
    clear_audit_logs,
    get_audit_log_by_id,
    get_audit_logs,
    record_audit_log,
)
from .db.auth import (  # noqa: F401
    authenticate_user,
    create_session,
    get_refresh_token,
    get_session,
    revoke_refresh_token,
    revoke_session,
    save_refresh_token,
)
from .db.auto_sync import (  # noqa: F401
    get_auto_sync_credentials,
    get_auto_sync_settings,
    mark_auto_sync_last_run,
    upsert_auto_sync_settings,
)
from .db.common import (  # noqa: F401
    ACCOUNT_TYPE_KEY_MAP,
    COLUMNS,
    VALID_REQ_TYPES,
    _clean_emp_id,
    _clean_text,
    _coerce_uuid_str,
    _normalize_req_type,
    natural_sort_key,
)
from .db.connection import (  # noqa: F401
    _INIT_DB_ADVISORY_LOCK_KEY,
    _init_db_lock,
    _initialized_dsns,
    _mask_dsn,
    _pg_dict_row,
    _resolve_dsn,
    ensure_db_initialized,
    get_db_connection,
    init_db,
)
from .db.hospitals import (  # noqa: F401
    VALID_HOSPITAL_GROUPS,
    _hospital_lookup_candidates,
    create_hospital,
    delete_hospital,
    get_hospital_by_id,
    list_hospitals,
    match_hospital_ids_for_record,
    update_hospital,
)
from .db.log_retention import (  # noqa: F401
    RETENTION_LIMITS,
    get_log_retention_settings,
    run_log_retention_cleanup,
    upsert_log_retention_settings,
)
from .db.migrations import _init_db_locked  # noqa: F401
from .db.request_queries import (  # noqa: F401
    SCOPE_TO_ACCOUNT_CODE,
    _hydrate_requests,
    get_all_records,
    get_paginated_records,
    get_request_filter_options,
    get_requests_summary,
    is_user_assigned_to_request,
)
from .db.requests import (  # noqa: F401
    REQUESTER_FIELD_TO_COLUMN,
    _auto_assign_request_in_tx,
    backfill_unassigned_requests,
    clear_all_records,
    delete_record_by_ref_no,
    export_records_to_csv_string,
    get_existing_request_statuses_by_ref_nos,
    get_open_requests,
    get_record_by_ref_no,
    get_request_audit_trails,
    iter_records_csv_chunks,
    mark_requests_auto_closed,
    save_or_update_batch,
    save_or_update_record,
    save_request_audit_trails,
    toggle_request_status,
    toggle_request_status_detail,
    update_requester_fields,
)
from .db.security import (  # noqa: F401
    _get_citizen_id_fernet,
    _resolve_pepper_bytes,
    compute_citizen_id_hmac,
    decrypt_citizen_id,
    decrypt_portal_password,
    encrypt_citizen_id,
    encrypt_portal_password,
)
from .db.sync import (  # noqa: F401
    clear_sync_history,
    get_database_stats,
    get_sync_history,
    get_sync_history_item,
    record_sync_history,
)
from .db.users import (  # noqa: F401
    _fetch_user_hospitals_map,
    _sync_user_hospitals_in_tx,
    create_user,
    delete_user,
    get_all_users,
    get_user_by_id,
    get_user_by_username,
    reset_user_password,
    seed_initial_admin,
    update_user,
    update_user_password,
)
