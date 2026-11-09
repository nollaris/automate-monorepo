from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.paolo_sync_service import parse_printable_html

client = TestClient(app)


@pytest.fixture
def auth_headers():
    # Login as operator to get auth headers
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_get_sync_scopes_unauthorized():
    res = client.get("/api/v1/sync/scopes")
    assert res.status_code == 401


def test_get_sync_scopes_success(auth_headers):
    res = client.get("/api/v1/sync/scopes", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data) == 4
    keys = [item["key"] for item in data]
    assert "phyathai" in keys
    assert "paolo" in keys
    assert "prasit" in keys
    assert "all" in keys


def test_parse_printable_html():
    sample_html = """
    <html>
        <body>
            <div class="header">
                <span>Ref No: ITUPTP-26-00499</span>
            </div>
            <table>
                <tr>
                    <td>รหัสพนักงาน: 123456</td>
                    <td>เลขที่บัตรประชาชน: 1-1002-00345-67-8</td>
                </tr>
                <tr>
                    <td>ชื่อผู้ขอ (ภาษาไทย): สมชาย ใจดี</td>
                    <td>ชื่อผู้ขอ (ภาษาอังกฤษ): Somchai Jaidee</td>
                </tr>
                <tr>
                    <td>สังกัด: เปาโล พหลโยธิน</td>
                    <td>ฝ่าย: เทคโนโลยีสารสนเทศ</td>
                    <td>แผนก: IT Support</td>
                </tr>
            </table>
            <div>
                <label><input type="checkbox" checked value="1" /> Domain Phyathai (AD)</label>
                <label><input type="checkbox" checked value="1" /> Internet</label>
            </div>
        </body>
    </html>
    """
    record = parse_printable_html(sample_html, hospital_hint="เปาโล")
    assert record["Ref No"] == "ITUPTP-26-00499"
    assert record["รหัสพนักงานผู้ขอ"] == "123456"
    assert record["เลขที่บัตรประชาชน"] == "1100200345678"
    assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "สมชาย ใจดี"
    assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Somchai Jaidee"
    assert record["แผนก"] == "IT Support"
    assert record["Domain Phyathai (AD)"] == "Y"
    assert record["Internet"] == "Y"
    assert record["hospital"] == "เปาโล"
    assert record["โรงพยาบาล"] == "เปาโล"


def test_parse_printable_html_spaced_and_titles():
    html = """
    <div>
        <span>Request No : ITUPLK-26-01202</span>
        <span>ชื่อ - นามสกุล (ภาษาไทย) : พญ. ศิริพร บุญส่ง</span>
        <span>Name - Surname : Dr. Siriporn Boonsong</span>
        <span>รหัสพนักงาน : 629995</span>
        <span>เลขที่บัตรประชาชน : 1-4805-00179-14-4</span>
        <span>ตำแหน่ง : แพทย์เฉพาะทาง</span>
        <span>สังกัด / ฝ่าย : สายการแพทย์</span>
        <span>แผนก / คลินิก : อายุรกรรม</span>
    </div>
    """
    record = parse_printable_html(html, hospital_hint="เปาโล เกษตร")
    assert record["Ref No"] == "ITUPLK-26-01202"
    assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "พญ. ศิริพร บุญส่ง"
    assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Dr. Siriporn Boonsong"
    assert record["รหัสพนักงานผู้ขอ"] == "629995"
    assert record["เลขที่บัตรประชาชน"] == "1480500179144"
    assert record["ตำแหน่ง"] == "แพทย์เฉพาะทาง"
    assert record["สังกัด"] == "สายการแพทย์"
    assert record["แผนก"] == "อายุรกรรม"
    assert record["hospital"] == "เปาโล เกษตร"
    assert record["โรงพยาบาล"] == "เปาโล เกษตร"


def test_paolo_sync_endpoint_stream(auth_headers):
    async def mock_stream(self):
        yield {"step": "auth", "progress": 10, "message": "Authenticating..."}
        yield {
            "step": "completed",
            "progress": 100,
            "message": "Done",
            "data": {"saved_count": 1},
        }

    with patch(
        "app.routers.sync.PaoloSyncService.run_sync_stream",
        mock_stream,
    ):
        res = client.post(
            "/api/v1/sync/paolo",
            json={"hospital": "paolo"},
            headers=auth_headers,
        )
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        body = res.text
        assert "data: {" in body
        assert "Authenticating..." in body
        assert "completed" in body


# ---------------------------------------------------------------- background jobs
import threading  # noqa: E402
import time  # noqa: E402

from app.services.paolo_sync_service import (  # noqa: E402
    PaoloSyncService,
    SyncBlockedError,
)
from app.services.sync_jobs import job_manager  # noqa: E402


def _wait_idle(timeout=5.0):
    end = time.time() + timeout
    while time.time() < end:
        cur = job_manager.current()
        if not cur or cur.status != "running":
            return
        time.sleep(0.05)
    raise AssertionError("job did not finish")


def _poll(auth_headers, job_id, want, timeout=5.0):
    end = time.time() + timeout
    while time.time() < end:
        data = client.get(f"/api/v1/sync/jobs/{job_id}", headers=auth_headers).json()[
            "data"
        ]
        if data["status"] == want:
            return data
        time.sleep(0.05)
    raise AssertionError(f"job never reached {want}: {data}")


def test_sync_job_runs_in_background_and_is_pollable(auth_headers):
    _wait_idle()

    def fake_worker(self, q):
        q.put({"step": "auth", "progress": 5, "message": "login"})
        q.put({"step": "processing_item", "progress": 50, "message": "half"})
        q.put(
            {
                "step": "completed",
                "progress": 100,
                "message": "done",
                "data": {"saved_count": 3, "skipped_existing": 7},
            }
        )
        q.put(None)

    with patch.object(PaoloSyncService, "_run_sync_worker", fake_worker):
        res = client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "paolo", "username": "u", "password": "SECRET-PW"},
            headers=auth_headers,
        )
        assert res.status_code == 202
        body = res.text
        assert "SECRET-PW" not in body  # credentials never echoed
        job_id = res.json()["data"]["id"]

        data = _poll(auth_headers, job_id, "completed")
        assert data["progress"] == 100
        assert data["result"]["saved_count"] == 3
        assert data["result"]["skipped_existing"] == 7
        assert any("half" in line for line in data["logs"])
        assert "SECRET-PW" not in str(data)


def test_sync_job_rejects_parallel_runs(auth_headers):
    _wait_idle()
    gate = threading.Event()

    def slow_worker(self, q):
        q.put({"step": "auth", "progress": 5, "message": "working"})
        gate.wait(5)
        q.put({"step": "completed", "progress": 100, "message": "ok"})
        q.put(None)

    with patch.object(PaoloSyncService, "_run_sync_worker", slow_worker):
        first = client.post(
            "/api/v1/sync/jobs", json={"hospital": "paolo"}, headers=auth_headers
        )
        assert first.status_code == 202
        second = client.post(
            "/api/v1/sync/jobs", json={"hospital": "paolo"}, headers=auth_headers
        )
        assert second.status_code == 409  # never two Cloudflare sessions at once

        cur = client.get("/api/v1/sync/jobs/current", headers=auth_headers)
        assert cur.json()["data"]["id"] == first.json()["data"]["id"]

        gate.set()
        _poll(auth_headers, first.json()["data"]["id"], "completed")


def test_sync_job_error_keeps_last_progress(auth_headers):
    _wait_idle()

    def failing_worker(self, q):
        q.put({"step": "processing_item", "progress": 60, "message": "mid"})
        q.put({"step": "error", "progress": 0, "message": "boom", "error": "boom"})
        q.put(None)

    with patch.object(PaoloSyncService, "_run_sync_worker", failing_worker):
        res = client.post(
            "/api/v1/sync/jobs", json={"hospital": "paolo"}, headers=auth_headers
        )
        data = _poll(auth_headers, res.json()["data"]["id"], "error")
        assert data["progress"] == 60
        assert data["error"] == "boom"


def test_sync_job_unknown_scope_and_unknown_id(auth_headers):
    assert (
        client.post(
            "/api/v1/sync/jobs", json={"hospital": "nope"}, headers=auth_headers
        ).status_code
        == 400
    )
    assert (
        client.get("/api/v1/sync/jobs/doesnotexist", headers=auth_headers).status_code
        == 404
    )


def test_cloudflare_backoff_aborts_after_repeated_blocks():
    svc = PaoloSyncService(username="u", password="p")
    waits = []
    with patch.object(
        PaoloSyncService,
        "_sleep_with_heartbeat",
        staticmethod(lambda q, secs, pct, why: waits.append(secs)),
    ):
        blocks = svc._handle_block(None, None, 0, 40)
        blocks = svc._handle_block(None, None, blocks, 40)
        assert waits == [30, 60]  # exponential backoff
        try:
            svc._handle_block(None, None, blocks, 40)
        except SyncBlockedError:
            pass
        else:
            raise AssertionError("expected SyncBlockedError")


def test_polite_pause_cools_down_after_each_batch():
    svc = PaoloSyncService(username="u", password="p")
    cooldowns = []
    with (
        patch("app.services.paolo_sync_service.sleep"),
        patch("app.services.paolo_sync_service.PAOLO_BATCH_SIZE", 3),
        patch.object(
            PaoloSyncService,
            "_sleep_with_heartbeat",
            staticmethod(lambda q, secs, pct, why: cooldowns.append(secs)),
        ),
    ):
        for n in range(1, 7):
            svc._polite_pause(None, n, 50)
    assert len(cooldowns) == 2  # after item 3 and item 6
