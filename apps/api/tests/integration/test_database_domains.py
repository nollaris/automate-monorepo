"""Direct async integration tests for extracted app.db.* domain modules."""

from sqlalchemy import text

from app.db import audit, auth, request_queries, requests, security, sync, users
from app.db.engine import _initialized_dsns, get_session_context, init_db


def test_db_security_round_trip():
    raw = "1100500123456"
    enc = security.encrypt_citizen_id(raw)
    assert enc and enc != raw
    assert security.decrypt_citizen_id(enc) == raw
    digest, last4 = security.compute_citizen_id_hmac(raw)
    assert digest and last4 == "3456"


async def test_db_users_and_auth_domains(migrated_postgres_db):
    dsn = migrated_postgres_db
    assert await users.get_user_by_username("operator", dsn=dsn) is None

    uid = await users.create_user(
        username="domain_op",
        password="Password123!",
        full_name="Domain Op",
        role="operator",
        hospital_codes=["PT1"],
        dsn=dsn,
    )
    fetched = await users.get_user_by_id(uid, dsn=dsn)
    assert fetched is not None
    assert fetched["hospital_codes"] == ["PT1"]

    authed = await auth.authenticate_user("domain_op", "Password123!", dsn=dsn)
    assert authed is not None and authed["id"] == uid


async def test_db_requests_audit_and_sync_domains(seeded_postgres_db):
    dsn = seeded_postgres_db
    assert await users.get_user_by_username("operator", dsn=dsn) is not None

    saved = await requests.save_or_update_batch(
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
    assert await requests.get_record_by_ref_no("DOM-26-0001", dsn=dsn) is not None
    paginated = await request_queries.get_paginated_records(
        scope_filter="ad", hospital_filter="PT1", dsn=dsn
    )
    assert paginated["total"] == 1

    await audit.record_audit_log(
        action="DOMAIN_TEST",
        username="admin",
        target_type="request",
        target_id="DOM-26-0001",
        status="success",
        dsn=dsn,
    )
    logs, total = await audit.get_audit_logs(action="DOMAIN_TEST", dsn=dsn)
    assert total == 1 and logs[0]["target_id"] == "DOM-26-0001"

    await sync.record_sync_history(
        job_id="job-domain-1",
        scope="paolo",
        status="completed",
        records_count=1,
        message="done",
        started_at="2026-11-24 12:00:00",
        finished_at="2026-11-24 12:00:05",
        dsn=dsn,
    )
    history = await sync.get_sync_history(limit=5, dsn=dsn)
    assert any(item["message"] == "done" for item in history)


async def test_audit_logs_migration_drops_ip_address_column_and_values(
    migrated_postgres_db,
):
    dsn = migrated_postgres_db
    async with get_session_context(dsn) as session:
        await session.execute(
            text("ALTER TABLE public.audit_logs ADD COLUMN ip_address INET")
        )
        await session.execute(
            text(
                """
                INSERT INTO public.audit_logs (action, username, target_type, target_id, ip_address, status)
                VALUES ('LEGACY_IP_EVENT', 'admin', 'auth', '1', '192.168.1.50'::inet, 'success')
                """
            )
        )
        await session.commit()

    _initialized_dsns.clear()
    await init_db(dsn)

    async with get_session_context(dsn) as session:
        res = await session.execute(
            text(
                """
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'audit_logs'
                  AND column_name = 'ip_address'
                """
            )
        )
        assert res.fetchone() is None

    logs, total = await audit.get_audit_logs(action="LEGACY_IP_EVENT", dsn=dsn)
    assert total == 1
    assert "ip_address" not in logs[0]
    assert logs[0]["username"] == "admin"
