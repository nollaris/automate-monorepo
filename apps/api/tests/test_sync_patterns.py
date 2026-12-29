"""Tests for DB-backed sync & name patterns, ReDoS guard, fail-fast, auto-close safety, and API."""

from __future__ import annotations

import asyncio
import os
import queue
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app import database as db
from app.core.exceptions import ValidationError
from app.db.hospitals import _hospital_lookup_candidates
from app.db.migrations import _DEFAULT_SYNC_PATTERNS
from app.main import app
from app.services.automate_sync_service import AutomateSyncService, parse_printable_html
from app.services.sync.patterns import (
    REQUIRED_PATTERN_TYPES,
    SyncPatternConfigError,
    SyncPatternSet,
    load_active_sync_patterns,
    validate_regex_safe,
    validate_sync_pattern,
)

client = TestClient(app)


def _seed_rows_in_memory() -> list[dict]:
    return [
        {
            "id": idx,
            "pattern_type": p_type,
            "pattern_value": p_val,
            "match_mode": p_mode,
            "target_value": p_target,
            "description": desc,
            "sort_order": order,
            "is_active": True,
        }
        for idx, (p_type, p_val, p_mode, p_target, desc, order) in enumerate(
            _DEFAULT_SYNC_PATTERNS, start=1
        )
    ]


def _login_headers(username: str, password: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------- pure unit tests (no DB required)


def test_seeded_pattern_set_parity_ref_no_and_blocks():
    ps = SyncPatternSet.from_rows(_seed_rows_in_memory())
    ps.validate_required()

    assert ps.is_allowed_ref_no("ITUPYT-26-00123") is True
    assert ps.is_allowed_ref_no("ITUPTP-26-00499") is True
    assert ps.is_allowed_ref_no("  ituplk-26-01202 ") is True
    assert ps.is_allowed_ref_no("ITNPYT-26-00123") is False
    assert ps.is_allowed_ref_no("REQ-2026-001") is False
    assert ps.is_allowed_ref_no("No Data") is False
    assert ps.is_allowed_ref_no("") is False
    assert ps.is_allowed_ref_no(None) is False

    assert (
        ps.extract_ref_no("Row text ITUPTP-26-00499 status pending")
        == "ITUPTP-26-00499"
    )
    assert ps.extract_ref_no("No reference here") == ""
    assert ps.matches_ref_no_full("ITUPTP-26-00499") is True
    assert ps.matches_ref_no_full("NOT-A-REF") is False

    assert ps.is_blocked_text("Just a moment...") is True
    assert ps.is_blocked_text("Cloudflare error 1015 rate limited") is True
    assert ps.is_blocked_text("MyTask table ready") is False

    assert ps.match_request_type("ขอ Reset Password") == "ขอ Reset Password"
    assert ps.match_request_type("ขอ Username ใหม่") == "ขอ Username"
    assert ps.match_request_type("ขอเพิ่มสิทธิ์ระบบ") == "ขอเพิ่ม/เปลี่ยนสิทธิ์"
    assert ps.match_request_type("ขอยกเลิกผู้ใช้") == "ขอยกเลิกผู้ใช้"
    assert ps.match_request_type("อื่น ๆ") == ""

    assert ps.match_infra_systems("Domain Phyathai (AD), E-mail, VPN") == [
        "Domain Phyathai (AD)",
        "E-mail (มีค่าใช้จ่าย)",
        "VPN (เฉพาะรังสีแพทย์)",
    ]
    assert ps.is_hospital_checkbox("checkbox-HospitalPT2") is True
    assert ps.is_hospital_checkbox("checkbox-Other") is False

    candidates = _hospital_lookup_candidates(
        "โรงพยาบาลพญาไท 2", ps.hospital_name_prefixes
    )
    assert "รพ. พญาไท 2" in candidates
    assert "รพ.พญาไท 2" in candidates


def test_parse_printable_html_requires_pattern_set():
    with pytest.raises(SyncPatternConfigError):
        parse_printable_html("<html></html>", patterns=None)  # type: ignore[arg-type]


def test_validate_regex_safe_accepts_valid_and_rejects_redos():
    compiled = validate_regex_safe(r"[A-Za-z]{3,8}-\d{2}-\d{4,8}")
    assert compiled.search("ITUPTP-26-00499") is not None

    # Invalid syntax
    with pytest.raises(ValidationError):
        validate_regex_safe(r"[unclosed")

    # Nested quantifier ReDoS patterns
    for bad in (r"(a+)+$", r"([a-zA-Z]+)*$", r"(a*){2,}b", r"(a|aa)+$"):
        with pytest.raises(ValidationError):
            validate_regex_safe(bad)

    # Field validation rules
    with pytest.raises(ValidationError):
        validate_sync_pattern(
            pattern_type="request_type",
            pattern_value="test",
            match_mode="contains",
            target_value="invalid_type",
        )
    with pytest.raises(ValidationError):
        validate_sync_pattern(
            pattern_type="infra_system",
            pattern_value="test",
            match_mode="contains",
            target_value="unknown_infra",
        )


def test_sync_pattern_set_validate_required_raises_when_empty():
    empty = SyncPatternSet.from_rows([])
    with pytest.raises(SyncPatternConfigError) as exc_info:
        empty.validate_required()
    for req_type in REQUIRED_PATTERN_TYPES:
        assert req_type in str(exc_info.value)


# ---------------------------------------------------------------- DB + API integration tests


def test_db_seeds_sync_patterns_and_hospital_patterns():
    async def _check():
        ps = await load_active_sync_patterns(require_all=True)
        assert ps.is_allowed_ref_no("ITUPT1-26-00001") is True
        catalog = await db.get_adscript_catalog_data()
        codes = {h["code"]: h for h in catalog["hospitals"]}
        assert "PT1" in codes
        assert "ITUPYT1" in codes["PT1"]["ref_no_patterns"]
        assert "พญาไท 1" in codes["PT1"]["name_patterns"]
        assert "PPG" not in codes
        assert {"prefix": "ITUPPCL", "office_code": "PPG"} in catalog[
            "multisite_ref_prefixes"
        ]
        assert "โรงพยาบาล" in catalog["hospital_name_prefixes"]
        assert "รพ." in catalog["hospital_name_prefixes"]

    asyncio.run(_check())


def test_sync_patterns_rbac_crud_and_audit_logs():
    admin_headers = _login_headers("admin", os.environ["ADMIN_PASSWORD"])
    op_headers = _login_headers("operator", "Operator@Automate2026")
    audit_headers = _login_headers("audit", "Audit@Automate2026")

    # Non-admin denied on management endpoints
    for hdrs in (op_headers, audit_headers):
        assert client.get("/api/v1/sync-patterns", headers=hdrs).status_code == 403
        assert (
            client.post(
                "/api/v1/sync-patterns",
                headers=hdrs,
                json={
                    "pattern_type": "block_marker",
                    "pattern_value": "blocked-by-role",
                    "match_mode": "contains",
                },
            ).status_code
            == 403
        )
        # Read-only adscript catalog allowed for authenticated operator/audit
        assert (
            client.get(
                "/api/v1/sync-patterns/adscript-catalog", headers=hdrs
            ).status_code
            == 200
        )

    # Reject invalid / ReDoS regex
    bad_res = client.post(
        "/api/v1/sync-patterns",
        headers=admin_headers,
        json={
            "pattern_type": "ref_no_extract",
            "pattern_value": "(a+)+$",
            "match_mode": "regex",
            "sort_order": 50,
            "is_active": True,
        },
    )
    assert bad_res.status_code in (400, 422)

    # Create
    create_res = client.post(
        "/api/v1/sync-patterns",
        headers=admin_headers,
        json={
            "pattern_type": "ref_no_allow",
            "pattern_value": "CUSTOM",
            "match_mode": "prefix",
            "description": "Allow CUSTOM prefix",
            "sort_order": 20,
            "is_active": True,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()["data"]
    pid = created["id"]
    assert created["updated_by_username"] == "admin"

    # Test endpoint
    test_res = client.post(
        "/api/v1/sync-patterns/test",
        headers=admin_headers,
        json={"sample": "CUSTOM-26-00001", "pattern_type": "ref_no_allow"},
    )
    assert test_res.status_code == 200
    assert test_res.json()["data"]["matched"] is True

    # Update
    upd_res = client.put(
        f"/api/v1/sync-patterns/{pid}",
        headers=admin_headers,
        json={
            "pattern_type": "ref_no_allow",
            "pattern_value": "CUSTOM2",
            "match_mode": "prefix",
            "description": "Updated CUSTOM2 prefix",
            "sort_order": 25,
            "is_active": True,
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["data"]["pattern_value"] == "CUSTOM2"

    # Delete
    del_res = client.delete(f"/api/v1/sync-patterns/{pid}", headers=admin_headers)
    assert del_res.status_code == 200

    # Verify audit logs recorded
    logs_res = client.get("/api/v1/logs?limit=50", headers=admin_headers)
    assert logs_res.status_code == 200
    actions = {item["action"] for item in logs_res.json()["data"]["logs"]}
    assert "SYNC_PATTERN_CREATE" in actions
    assert "SYNC_PATTERN_UPDATE" in actions
    assert "SYNC_PATTERN_DELETE" in actions


def test_sync_fail_fast_when_pattern_load_fails_skips_reconcile():
    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.load_active_sync_patterns",
            side_effect=SyncPatternConfigError(
                "Missing required active sync pattern(s): ref_no_allow"
            ),
        ),
        patch.object(service.session, "login") as mock_login,
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        item = q.get_nowait()
        if item is not None:
            events.append(item)

    assert any(e["step"] == "error" for e in events)
    assert not any(e["step"] == "completed" for e in events)
    mock_login.assert_not_called()
    mock_auto_close.assert_not_called()


def test_reconcile_does_not_auto_close_filtered_pending_cases():
    # Narrow ref_no_allow to ITUPT1 only; ITUPT2 pending case must NOT be auto-closed
    rows = [r for r in _seed_rows_in_memory() if r["pattern_type"] != "ref_no_allow"]
    rows.append(
        {
            "id": 999,
            "pattern_type": "ref_no_allow",
            "pattern_value": "ITUPT1",
            "match_mode": "prefix",
            "target_value": None,
            "sort_order": 10,
            "is_active": True,
        }
    )
    narrow_patterns = SyncPatternSet.from_rows(rows)
    service = AutomateSyncService(username="u", password="p", patterns=narrow_patterns)
    q: queue.Queue = queue.Queue()

    open_cases = [
        {"id": 1, "ref_no": "ITUPT1-26-00001"},  # allowed, missing from source -> close
        {
            "id": 2,
            "ref_no": "ITUPT2-26-00002",
        },  # filtered out by new pattern -> keep open!
    ]

    with (
        patch("app.services.sync.runner.get_open_requests") as mock_open,
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_close,
    ):

        async def _fake_open():
            return open_cases

        async def _fake_close(ids, **_kwargs):
            assert ids == [1]
            return len(ids)

        mock_open.side_effect = _fake_open
        mock_close.side_effect = _fake_close

        kept, closed, reason = service._reconcile_open_cases(
            q,
            source_ref_nos=set(),
            all_targets_complete=True,
            incomplete_reasons=[],
            seen_portal_ref_nos={"ITUPT2-26-00002"},
            patterns=narrow_patterns,
        )

    assert reason is None
    assert kept == 1
    assert closed == 1


def test_worker_reloads_patterns_fresh_on_every_job():
    async def _run():
        # Job 1: default ITU pattern allows ITU, rejects XYZ
        service1 = AutomateSyncService(username="u", password="p")
        q1: queue.Queue = queue.Queue()
        with (
            patch.object(service1.session, "login", return_value=(False, "stop")),
        ):
            service1._run_sync_worker(q1)
        assert service1._active_patterns is not None
        assert service1._active_patterns.is_allowed_ref_no("XYZ-26-00001") is False

        # Admin adds XYZ pattern in DB (no worker restart)
        await db.create_sync_pattern(
            pattern_type="ref_no_allow",
            pattern_value="XYZ",
            match_mode="prefix",
            sort_order=20,
            is_active=True,
        )

        # Job 2: new service instance loads updated DB patterns automatically
        service2 = AutomateSyncService(username="u", password="p")
        q2: queue.Queue = queue.Queue()
        with (
            patch.object(service2.session, "login", return_value=(False, "stop")),
        ):
            service2._run_sync_worker(q2)
        assert service2._active_patterns is not None
        assert service2._active_patterns.is_allowed_ref_no("XYZ-26-00001") is True

        # Check block marker probe also uses freshly loaded patterns
        res_ok = httpx.Response(200, text="<html><title>Normal</title></html>")
        assert service2._is_blocked(res_ok) is False

    asyncio.run(_run())
