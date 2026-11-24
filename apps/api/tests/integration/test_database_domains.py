"""Direct integration tests for extracted app.db.* domain modules."""

import psycopg

from app.db import audit, auth, request_queries, requests, security, sync, users


def test_db_security_round_trip():
    raw = "1100500123456"
    enc = security.encrypt_citizen_id(raw)
    assert enc and enc != raw
    assert security.decrypt_citizen_id(enc) == raw
    digest, last4 = security.compute_citizen_id_hmac(raw)
    assert digest and last4 == "3456"


def test_db_users_and_auth_domains(migrated_postgres_db):
    dsn = migrated_postgres_db
    # Only initial admin exists on migrated-only DB (operator/audit not seeded)
    assert users.get_user_by_username("operator", dsn=dsn) is None

    uid = users.create_user(
        username="domain_op",
        password="Password123!",
        full_name="Domain Op",
        role="operator",
        hospital_codes=["PT1"],
        dsn=dsn,
    )
    fetched = users.get_user_by_id(uid, dsn=dsn)
    assert fetched is not None
    assert fetched["hospital_codes"] == ["PT1"]

    authed = auth.authenticate_user("domain_op", "Password123!", dsn=dsn)
    assert authed is not None and authed["id"] == uid


def test_db_requests_audit_and_sync_domains(seeded_postgres_db):
    dsn = seeded_postgres_db
    assert users.get_user_by_username("operator", dsn=dsn) is not None

    saved = requests.save_or_update_batch(
        [
            {
                "Ref No": "DOM-26-0001",
                "ชื่อผู้ขอ (ภาษาไทย)": "ทดสอบ",
                "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Domain Test",
                "โรงพยาบาล": "โรงพยาบาลพญาไท 1",
                "Domain Phyathai (AD)": "Y",
            }
        ],
        dsn=dsn,
    )
    assert saved == 1
    assert requests.get_record_by_ref_no("DOM-26-0001", dsn=dsn) is not None
    paginated = request_queries.get_paginated_records(
        scope_filter="ad", hospital_filter="PT1", dsn=dsn
    )
    assert paginated["total"] == 1

    audit.record_audit_log(
        action="DOMAIN_TEST",
        username="admin",
        target_type="request",
        target_id="DOM-26-0001",
        status="success",
        dsn=dsn,
    )
    logs, total = audit.get_audit_logs(action="DOMAIN_TEST", dsn=dsn)
    assert total == 1 and logs[0]["target_id"] == "DOM-26-0001"

    sync.record_sync_history(
        job_id="job-domain-1",
        scope="paolo",
        status="completed",
        records_count=1,
        message="done",
        started_at="2026-11-24 12:00:00",
        finished_at="2026-11-24 12:00:05",
        dsn=dsn,
    )
    history = sync.get_sync_history(limit=5, dsn=dsn)
    assert any(item["message"] == "done" for item in history)


def test_audit_logs_migration_drops_ip_address_column_and_values(migrated_postgres_db):
    dsn = migrated_postgres_db
    db_conn = psycopg.connect(dsn)
    try:
        with db_conn.cursor() as cur:
            cur.execute("ALTER TABLE public.audit_logs ADD COLUMN ip_address INET")
            cur.execute(
                """
                INSERT INTO public.audit_logs (action, username, target_type, target_id, ip_address, status)
                VALUES ('LEGACY_IP_EVENT', 'admin', 'auth', '1', '192.168.1.50'::inet, 'success')
                """
            )
            db_conn.commit()
    finally:
        db_conn.close()

    from app.db.connection import _initialized_dsns, init_db

    _initialized_dsns.discard(dsn)
    init_db(dsn)

    check_conn = psycopg.connect(dsn)
    try:
        with check_conn.cursor() as cur:
            cur.execute(
                """
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'audit_logs'
                  AND column_name = 'ip_address'
                """
            )
            assert cur.fetchone() is None
    finally:
        check_conn.close()

    logs, total = audit.get_audit_logs(action="LEGACY_IP_EVENT", dsn=dsn)
    assert total == 1
    assert "ip_address" not in logs[0]
    assert logs[0]["username"] == "admin"
