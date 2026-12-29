import asyncio
import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.automate_sync_service import parse_printable_html
from app.services.sync.patterns import load_active_sync_patterns

client = TestClient(app)


def _seeded_patterns():
    return asyncio.run(load_active_sync_patterns(require_all=True))


@pytest.fixture
def auth_headers():
    # Login as admin to get auth headers (sync endpoints require admin role)
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]},
    )
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_get_sync_scopes_removed(auth_headers):
    res = client.get("/api/v1/sync/scopes", headers=auth_headers)
    assert res.status_code == 404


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
    record = parse_printable_html(
        sample_html, hospital_hint="เปาโล", patterns=_seeded_patterns()
    )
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
    record = parse_printable_html(
        html, hospital_hint="เปาโล เกษตร", patterns=_seeded_patterns()
    )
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


# ---------------------------------------------------------------- background jobs
from app.queue import sync_queue  # noqa: E402
from app.services.automate_sync_service import (  # noqa: E402
    AutomateSyncService,
    SyncBlockedError,
)
from app.worker import run_claimed_job  # noqa: E402


def test_sync_job_enqueues_and_worker_runs_pollable(auth_headers):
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

    with patch.object(AutomateSyncService, "_run_sync_worker", fake_worker):
        res = client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "paolo", "username": "u", "password": "SECRET-PW"},
            headers=auth_headers,
        )
        assert res.status_code == 202
        body = res.text
        assert "SECRET-PW" not in body  # credentials never echoed
        queued_data = res.json()["data"]
        assert queued_data["status"] == "queued"
        assert queued_data["queue_position"] == 1
        job_id = queued_data["id"]

        claimed = sync_queue.claim_next("test-worker:1")
        assert claimed is not None
        assert str(claimed["id"]) == job_id
        status = run_claimed_job(claimed, "test-worker:1")
        assert status == "completed"

        data = client.get(f"/api/v1/sync/jobs/{job_id}", headers=auth_headers).json()[
            "data"
        ]
        assert data["status"] == "completed"
        assert data["progress"] == 100
        assert data["result"]["saved_count"] == 3
        assert data["result"]["skipped_existing"] == 7
        assert any("half" in line for line in data["logs"])
        assert "SECRET-PW" not in str(data)


def test_sync_job_queues_sequentially_and_blocks_concurrent_claim(auth_headers):
    first = client.post(
        "/api/v1/sync/jobs",
        json={"hospital": "paolo", "username": "u", "password": "p"},
        headers=auth_headers,
    )
    assert first.status_code == 202
    assert first.json()["data"]["queue_position"] == 1

    second = client.post(
        "/api/v1/sync/jobs",
        json={"hospital": "paolo", "username": "u", "password": "p"},
        headers=auth_headers,
    )
    assert second.status_code == 202
    assert second.json()["data"]["status"] == "queued"
    assert second.json()["data"]["queue_position"] == 2

    claimed1 = sync_queue.claim_next("worker-1")
    assert claimed1 is not None
    assert str(claimed1["id"]) == first.json()["data"]["id"]

    # While first job is running, second job cannot be claimed
    assert sync_queue.claim_next("worker-2") is None

    cur = client.get("/api/v1/sync/jobs/current", headers=auth_headers)
    assert cur.json()["data"]["id"] == first.json()["data"]["id"]
    assert cur.json()["data"]["status"] == "running"


def test_sync_job_error_keeps_last_progress(auth_headers):
    def failing_worker(self, q):
        q.put({"step": "processing_item", "progress": 60, "message": "mid"})
        q.put({"step": "error", "progress": 0, "message": "boom", "error": "boom"})
        q.put(None)

    with patch.object(AutomateSyncService, "_run_sync_worker", failing_worker):
        res = client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "paolo", "username": "u", "password": "p"},
            headers=auth_headers,
        )
        job_id = res.json()["data"]["id"]
        claimed = sync_queue.claim_next("worker-err")
        assert claimed is not None
        assert run_claimed_job(claimed, "worker-err") == "error"

        data = client.get(f"/api/v1/sync/jobs/{job_id}", headers=auth_headers).json()[
            "data"
        ]
        assert data["status"] == "error"
        assert data["progress"] == 60
        assert data["error"] == "boom"


def test_sync_job_unknown_scope_and_unknown_id(auth_headers):
    # Deprecated `hospital` field is ignored and normalized to "all"
    res = client.post(
        "/api/v1/sync/jobs",
        json={"hospital": "nope", "username": "u", "password": "p"},
        headers=auth_headers,
    )
    assert res.status_code == 202
    assert res.json()["data"]["scope"] == "all"
    assert (
        client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "paolo"},
            headers=auth_headers,
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "paolo", "username": "   ", "password": "p"},
            headers=auth_headers,
        ).status_code
        == 400
    )
    assert (
        client.get("/api/v1/sync/jobs/doesnotexist", headers=auth_headers).status_code
        == 404
    )


def test_cloudflare_backoff_aborts_after_repeated_blocks():
    svc = AutomateSyncService(username="u", password="p")
    waits = []
    with patch.object(
        AutomateSyncService,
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


def test_paolo_session_requires_explicit_credentials():
    from app.services.automate_sync_service import AutomateSession

    session = AutomateSession(username="", password="")
    ok, msg = session.login()
    assert ok is False
    assert "required" in msg.lower()


def test_paolo_session_login_fails_when_stuck_on_login_page():
    from unittest.mock import MagicMock

    from app.services.automate_sync_service import AutomateSession

    session = AutomateSession(username="user", password="wrong-password")

    login_page_html = """
    <html><body>
      <form action="/Account/Login" method="post">
        <input name="__RequestVerificationToken" value="tok123" />
        <input name="ReturnUrl" value="/connect/authorize" />
        <input id="Username" name="Username" />
        <input id="txtpassword" name="Password" type="password" />
        <button id="btnlogin" name="button" value="login">Login</button>
      </form>
    </body></html>
    """
    failed_post_html = """
    <html><body>
      <div class="validation-summary-errors">Invalid credentials</div>
      <form action="/Account/Login" method="post">
        <input name="Password" type="password" />
        <button id="btnlogin" name="button" value="login">Login</button>
      </form>
    </body></html>
    """

    get_res = MagicMock(
        status_code=200,
        url="https://automate-auth.phyathai.com/Account/Login",
        text=login_page_html,
    )
    post_res = MagicMock(
        status_code=200,
        url="https://automate-auth.phyathai.com/Account/Login",
        text=failed_post_html,
    )
    session.client.get = MagicMock(return_value=get_res)
    session.client.post = MagicMock(return_value=post_res)

    ok, msg = session.login()
    assert ok is False
    assert "Invalid credentials" in msg


def test_paolo_session_login_succeeds_after_oidc_callback():
    from unittest.mock import MagicMock

    from app.services.automate_sync_service import AutomateSession

    session = AutomateSession(username="user", password="correct-password")

    login_page_html = """
    <html><body>
      <form action="/Account/Login" method="post">
        <input name="__RequestVerificationToken" value="tok123" />
        <input name="ReturnUrl" value="/connect/authorize" />
      </form>
    </body></html>
    """
    oidc_post_html = """
    <html><body>
      <form action="https://automate.paolohospital.com/signin-oidc" method="post">
        <input name="id_token" value="dummy-id-token" />
        <input name="code" value="dummy-code" />
      </form>
    </body></html>
    """

    get_res = MagicMock(
        status_code=200,
        url="https://automate-auth.phyathai.com/Account/Login",
        text=login_page_html,
    )
    login_post_res = MagicMock(
        status_code=200,
        url="https://automate-auth.phyathai.com/connect/authorize/callback",
        text=oidc_post_html,
    )
    oidc_res = MagicMock(
        status_code=200,
        url="https://automate.paolohospital.com/th/Task/MyTask",
        text="<html><body><table id='table-primary'></table></body></html>",
    )
    session.client.get = MagicMock(return_value=get_res)
    session.client.post = MagicMock(side_effect=[login_post_res, oidc_res])

    ok, msg = session.login()
    assert ok is True
    assert "successful" in msg.lower()


def test_parse_printable_html_with_dom_controls():
    modal_html = "<div class='modal-body'><span>Ref No: ITUPT1-26-00111</span></div>"
    dom_controls = [
        {
            "tag": "input",
            "type": "text",
            "name": "EmpId",
            "label": "รหัสพนักงานผู้ขอ",
            "value": "998877",
            "checked": False,
        },
        {
            "tag": "input",
            "type": "text",
            "name": "ThaiName",
            "label": "ชื่อผู้ขอ (ภาษาไทย)",
            "value": "นายทดสอบ ระบบ",
            "checked": False,
        },
        {
            "tag": "input",
            "type": "radio",
            "name": "ReqType",
            "label": "ขอ Username",
            "value": "1",
            "checked": True,
        },
        {
            "tag": "input",
            "type": "checkbox",
            "name": "DomainAD",
            "label": "Domain Phyathai (AD)",
            "value": "on",
            "checked": True,
        },
        {
            "tag": "textarea",
            "type": "",
            "name": "Remark",
            "label": "ข้อมูลเพิ่มเติม",
            "value": "Need VPN access",
            "checked": False,
        },
    ]
    record = parse_printable_html(
        modal_html,
        hospital_hint="Phyathai",
        dom_controls=dom_controls,
        patterns=_seeded_patterns(),
    )
    assert record["Ref No"] == "ITUPT1-26-00111"
    assert record["รหัสพนักงานผู้ขอ"] == "998877"
    assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "นายทดสอบ ระบบ"
    assert record["ประเภทการขอ"] == "ขอ Username"
    assert record["Domain Phyathai (AD)"] == "Y"
    assert record["ข้อมูลเพิ่มเติม"] == "Need VPN access"


def test_parse_audit_trails_from_html():
    from app.services.automate_sync_service import parse_audit_trails_from_html

    html = """
    <div class="panel">
      <a href="#collapseAudit">Audit Trails</a>
      <div id="collapseAudit">
        <table>
          <thead>
            <tr>
              <th>Step</th>
              <th>Action By</th>
              <th>Status</th>
              <th>Date/Time</th>
              <th>Comment</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Submit Request</td>
              <td>Somchai Jaidee</td>
              <td>Submitted</td>
              <td>2026-11-15 09:00</td>
              <td>New employee</td>
            </tr>
            <tr>
              <td>Manager Approve</td>
              <td>Suda Manager</td>
              <td>Approved</td>
              <td>2026-11-15 10:15</td>
              <td>OK</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    """
    trails = parse_audit_trails_from_html(html)
    assert len(trails) == 2
    assert trails[0]["action"] == "Submit Request"
    assert trails[0]["action_by"] == "Somchai Jaidee"
    assert trails[0]["status"] == "Submitted"
    assert trails[0]["action_at"] == "2026-11-15 09:00"
    assert trails[0]["comment"] == "New employee"
    assert trails[1]["seq"] == 2
    assert trails[1]["status"] == "Approved"


def test_parse_jsonform_html_and_audit_trails():
    from app.services.automate_sync_service import (
        parse_audit_trails_from_html,
        parse_printable_html,
    )

    html = """
    <div class="card-wrapper remove-on-close noti-card focus">
      <div class="form-card">
        <form id="JsonForm_354744" class="json-form">
          <input type="hidden" name="requestnoData" value="ITUPLS-26-0081" />
          <input type="hidden" name="RequestReplace" value="true" />
          <label><input type="checkbox" name="checkbox-RequestReplace" value="true" checked /> ขอแทน</label>
          <input type="text" name="EmpID" value="900001" />
          <input type="text" name="EmpName" value="นายสมศักดิ์ ผู้ยื่นแทน" />
          <input type="text" name="EmpNameENG" value="Mr. Somsak Proxy" />
          <input type="text" name="S02_ID" value="551234" />
          <input type="text" name="S02_NameTH" value="น.ส.พัชรินทร์ ทับทิม" />
          <input type="text" name="S02_NameENG" value="Patcharin Tubtim" />
          <input type="text" name="S02_Position" value="Physical Therapist" />
          <input type="text" name="S02_Under._Display" value="Phyathai 2" />
          <input type="text" name="S02_Side._Display" value="Medical" />
          <input type="text" name="S02_Department._Display" value="Rehabilitation" />
          <input type="text" name="S02_IDCard" value="1-1001-00100-10-0" />
          <input type="text" name="S04_Requestion" value="ขอ Username, ขอ Email" />
          <input type="text" name="SystemInfra" value="Phyathai (AD),E-mail" />
          <label><input type="checkbox" name="checkbox-HospitalPT2" value="PT2" checked /> PT2</label>
          <textarea name="S04_Detail">Please create AD and Email account</textarea>
        </form>
      </div>
      <div class="json-form">
        <div class="form-section" id="section-history-JsonForm_354744">
          <table>
            <tbody>
              <tr>
                <th>วันที่กระทำ</th>
                <th>ชื่อ</th>
                <th>สถานะ</th>
                <th>กระทำ</th>
                <th>สถานะล่าสุด</th>
                <th></th>
              </tr>
              <tr>
                <td><span title="14 พ.ย. 2026 17:23:50">Yesterday at 17:23</span></td>
                <td>น.ส.พัชรินทร์ ทับทิม</td>
                <td>Pending Approve</td>
                <td>Submit Request</td>
                <td>Waiting IT</td>
                <td>ขอแทน</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    """

    record = parse_printable_html(
        html, hospital_hint="Phyathai", patterns=_seeded_patterns()
    )
    assert record["Ref No"] == "ITUPLS-26-0081"
    assert record["รหัสพนักงานผู้ขอ"] == "551234"
    assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "น.ส.พัชรินทร์ ทับทิม"
    assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Patcharin Tubtim"
    assert record["เลขที่บัตรประชาชน"] == "1100100100100"
    assert record["ตำแหน่ง"] == "Physical Therapist"
    assert record["สังกัด"] == "Phyathai 2"
    assert record["ฝ่าย"] == "Medical"
    assert record["แผนก"] == "Rehabilitation"
    assert record["โรงพยาบาล"] == "PT2"
    assert record["ประเภทการขอ"] == "ขอ Username"
    assert record["Domain Phyathai (AD)"] == "Y"
    assert record["E-mail (มีค่าใช้จ่าย)"] == "Y"
    assert "ยื่นคำขอแทนโดย" in record.get("ข้อมูลเพิ่มเติม", "")

    trails = parse_audit_trails_from_html(html)
    assert len(trails) == 1
    assert trails[0]["action_at"] == "14 พ.ย. 2026 17:23:50"
    assert trails[0]["action_by"] == "น.ส.พัชรินทร์ ทับทิม"
    assert trails[0]["status"] == "Pending Approve"
    assert trails[0]["action"] == "Submit Request"
    assert trails[0]["comment"] == "Waiting IT"
    assert trails[0]["raw_data"]["สถานะล่าสุด"] == "Waiting IT"


def test_upload_pdf_filters_non_itu_documents(auth_headers):
    def fake_parse(path):
        if "itn" in str(path).lower():
            return {"Ref No": "ITNPYT-26-00001", "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย"}
        return {"Ref No": "ITUPYT-26-00002", "ชื่อผู้ขอ (ภาษาไทย)": "สมหญิง"}

    with (
        patch("app.routers.upload.parse_form_pdf", side_effect=fake_parse),
        patch(
            "app.routers.upload.db.save_or_update_batch", return_value=1
        ) as mock_save,
        patch("app.routers.upload.db.get_all_records", return_value=[]),
        patch("app.routers.upload.db.record_audit_log"),
    ):
        # Mixed upload: 1 ITN (skipped) + 1 ITU (imported)
        res = client.post(
            "/api/v1/uploads",
            files=[
                ("pdf_files", ("itn_doc.pdf", b"%PDF-1.4 itn", "application/pdf")),
                ("pdf_files", ("itu_doc.pdf", b"%PDF-1.4 itu", "application/pdf")),
            ],
            headers=auth_headers,
        )
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["saved_count"] == 1
        assert body["processed_files"] == ["itu_doc.pdf"]
        assert len(body["errors"]) == 1
        assert "ITNPYT-26-00001" in body["errors"][0]
        saved_records = mock_save.call_args[0][0]
        assert len(saved_records) == 1
        assert saved_records[0]["Ref No"] == "ITUPYT-26-00002"

        # ITN-only upload: rejected with 400
        mock_save.reset_mock()
        res_only_itn = client.post(
            "/api/v1/uploads",
            files=[
                ("pdf_files", ("itn_only.pdf", b"%PDF-1.4 itn", "application/pdf")),
            ],
            headers=auth_headers,
        )
        assert res_only_itn.status_code == 400
        assert "ITNPYT-26-00001" in res_only_itn.json()["error"]["message"]
        mock_save.assert_not_called()


def test_paolo_sync_worker_filters_non_itu_rows():
    import queue

    import httpx

    table_html = """
    <html><body>
    <table id="table-primary">
      <tbody>
        <tr class="form-card" data-url="/th/Task/Form/1"><td>ITNPYT-26-00001 Request ITN</td></tr>
        <tr class="form-card" data-url="/th/Task/Form/2"><td>ITUPYT-26-00002 Request ITU</td></tr>
        <tr class="form-card" data-url="/th/Task/Form/3"><td>No ref visible in row</td></tr>
      </tbody>
    </table>
    </body></html>
    """
    form_html = "<html><body><form class='json-form'></form></body></html>"

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200,
                text=table_html,
                request=httpx.Request("GET", url),
            )
        return httpx.Response(
            200,
            text=form_html,
            request=httpx.Request("GET", url),
        )

    parse_results = iter(
        [
            {"Ref No": "ITUPYT-26-00002", "ชื่อผู้ขอ (ภาษาไทย)": "สมหญิง"},
            {"Ref No": "ITNPYT-26-00099", "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย"},
        ]
    )

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={},
        ),
        patch("app.services.sync.runner.get_open_requests", return_value=[]),
        patch(
            "app.services.sync.runner.parse_printable_html",
            side_effect=lambda *a, **kw: next(parse_results),
        ),
        patch(
            "app.services.sync.runner.parse_audit_trails_from_html",
            return_value=[],
        ),
        patch(
            "app.services.sync.runner.save_or_update_batch", return_value=1
        ) as mock_save,
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)

    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["saved_count"] == 1
    assert completed[0]["data"]["skipped_filtered"] == 2
    assert "2 non-ITU" in completed[0]["message"]
    mock_save.assert_called_once()
    assert mock_save.call_args[0][0][0]["Ref No"] == "ITUPYT-26-00002"


def test_get_sync_history_detail_success(auth_headers):
    sample_item = {
        "id": "11111111-1111-1111-1111-111111111111",
        "scope": "all",
        "source": "manual",
        "status": "completed",
        "records_count": 5,
        "message": "Done",
        "triggered_by": "operator",
        "started_at": "2026-11-27T10:00:00+07:00",
        "finished_at": "2026-11-27T10:01:00+07:00",
        "logs": "line 1\nline 2",
    }
    with patch(
        "app.services.sync_service.db.get_sync_history_item", return_value=sample_item
    ):
        res = client.get(
            "/api/v1/sync/history/11111111-1111-1111-1111-111111111111",
            headers=auth_headers,
        )
    assert res.status_code == 200
    assert res.json()["data"]["id"] == sample_item["id"]
    assert res.json()["data"]["records_count"] == 5


def test_get_sync_history_detail_not_found(auth_headers):
    with patch("app.services.sync_service.db.get_sync_history_item", return_value=None):
        res = client.get(
            "/api/v1/sync/history/22222222-2222-2222-2222-222222222222",
            headers=auth_headers,
        )
    assert res.status_code == 404


def test_discover_datatables_ajax_and_pagination():
    import queue

    import httpx

    from app.services.sync.html_parser import _discover_datatables_ajax

    page_html = """
    <html><body>
      <table id="table-primary"><tbody></tbody></table>
      <script>
        $('#table-primary').DataTable({
          ajax: { url: '/th/Task/GetMyTask', type: 'POST' }
        });
      </script>
    </body></html>
    """
    ajax_info = _discover_datatables_ajax(
        page_html, "https://automate.paolohospital.com/th/Task/MyTask"
    )
    assert ajax_info == (
        "https://automate.paolohospital.com/th/Task/GetMyTask",
        "POST",
        {},
    )

    detail_html = """
    <form class="json-form">
      <input name="requestnoData" value="ITUPTP-26-00010" />
      <input name="EmpName" value="สมชาย ใจดี" />
    </form>
    """

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=page_html, request=httpx.Request("GET", url)
            )
        if "/th/Task/GetMyTask" in url:
            assert kwargs.get("method") == "POST"
            return httpx.Response(
                200,
                json={
                    "recordsTotal": 1,
                    "recordsFiltered": 1,
                    "data": [
                        {
                            "dataUrl": "/th/Task/Form/10",
                            "refNo": "ITUPTP-26-00010",
                        }
                    ],
                },
                request=httpx.Request("POST", url),
            )
        return httpx.Response(200, text=detail_html, request=httpx.Request("GET", url))

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={},
        ),
        patch("app.services.sync.runner.get_open_requests", return_value=[]),
        patch(
            "app.services.sync.runner.save_or_update_batch", return_value=1
        ) as mock_save,
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)

    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["saved_count"] == 1
    mock_save.assert_called_once()
    assert mock_save.call_args[0][0][0]["Ref No"] == "ITUPTP-26-00010"


def test_session_fetch_html_auto_submits_oidc_form_post():
    import httpx

    from app.services.automate_sync_service import AutomateSession

    session = AutomateSession(username="u", password="p")
    oidc_html = """
    <html><body>
      <form action="https://automate.phyathai.com/signin-oidc" method="post">
        <input type="hidden" name="id_token" value="tok123" />
        <input type="hidden" name="state" value="st456" />
      </form>
    </body></html>
    """
    calls = []

    def fake_get(url, **kwargs):
        calls.append(("GET", url))
        return httpx.Response(200, text=oidc_html, request=httpx.Request("GET", url))

    def fake_post(url, **kwargs):
        calls.append(("POST", url, kwargs.get("data")))
        return httpx.Response(
            200,
            text="<html><body><table id='table-primary'></table></body></html>",
            request=httpx.Request("POST", url),
        )

    with (
        patch.object(session.client, "get", side_effect=fake_get),
        patch.object(session.client, "post", side_effect=fake_post),
    ):
        res = session.fetch_html("https://automate.phyathai.com/th/Task/MyTask")

    assert res.status_code == 200
    assert calls[0] == ("GET", "https://automate.phyathai.com/th/Task/MyTask")
    assert calls[1] == (
        "POST",
        "https://automate.phyathai.com/signin-oidc",
        {"id_token": "tok123", "state": "st456"},
    )
    session.close()


def test_is_blocked_and_sync_blocked_error():
    import queue

    import httpx

    res_429 = httpx.Response(429, text="Too many requests")
    res_cf = httpx.Response(403, text="<html><title>Just a moment...</title></html>")
    res_ok = httpx.Response(200, text="<html><title>MyTask</title></html>")

    patterns = _seeded_patterns()
    service = AutomateSyncService(
        username="u", password="p", hospital_scope="paolo", patterns=patterns
    )
    assert service._is_blocked(res_429) is True
    assert service._is_blocked(res_cf) is True
    assert service._is_blocked(res_ok) is False

    q: queue.Queue = queue.Queue()

    with (
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", return_value=res_cf),
        patch.object(service, "_sleep_with_heartbeat"),
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)

    errors = [e for e in events if e.get("step") == "error"]
    assert len(errors) == 1
    assert "Cloudflare" in errors[0]["error"]


def test_cancel_mid_request_emits_cancelled_not_error():
    import queue

    service = AutomateSyncService(username="u", password="p", hospital_scope="paolo")
    q: queue.Queue = queue.Queue()

    def close_and_raise(*args, **kwargs):
        service.cancel()
        raise RuntimeError("Cannot send a request, as the client has been closed.")

    with (
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=close_and_raise),
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)

    assert any(e.get("step") == "cancelled" for e in events)
    assert not any(e.get("step") == "error" for e in events)


def test_load_more_fallback_cursor_pagination():
    import queue

    import httpx

    empty_table_html = "<html><body><table id='table-primary'></table></body></html>"
    card_page_1 = "".join(
        f'<div class="form-card" data-url="/th/Forms/JsonForm/Form/{i}" '
        f'data-modified="2026-12-01T00:00:00">ITUPTP-26-{10000 + i}</div>'
        for i in range(50)
    )
    card_page_2 = (
        '<div class="form-card" data-url="/th/Forms/JsonForm/Form/99" '
        'data-modified="2026-11-30T00:00:00">ITUPTP-26-10099</div>'
    )

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=empty_table_html, request=httpx.Request("GET", url)
            )
        if "/th/Task/LoadMore" in url:
            mod = (kwargs.get("params") or {}).get("modified")
            body = card_page_1 if mod == "2100-01-01T00:00:00" else card_page_2
            return httpx.Response(200, text=body, request=httpx.Request("GET", url))
        ref_idx = url.rsplit("/", 1)[-1]
        ref_num = 10099 if ref_idx == "99" else 10000 + int(ref_idx)
        form_html = (
            f'<form class="json-form">'
            f'<input name="requestnoData" value="ITUPTP-26-{ref_num}" />'
            f'<input name="EmpName" value="ทดสอบ" />'
            f"</form>"
        )
        return httpx.Response(200, text=form_html, request=httpx.Request("GET", url))

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={},
        ),
        patch("app.services.sync.runner.get_open_requests", return_value=[]),
        patch(
            "app.services.sync.runner.save_or_update_batch", return_value=1
        ) as mock_save,
    ):
        service._run_sync_worker(q)

    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)

    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["saved_count"] == 51
    assert completed[0]["data"]["total_discovered"] == 51
    assert mock_save.call_count == 51


# ---------------------------------------------------------------- auto-close & refresh


def _collect_sync_events(q) -> list[dict]:
    events = []
    while not q.empty():
        ev = q.get()
        if ev is not None:
            events.append(ev)
    return events


def test_sync_refreshes_open_case_and_auto_closes_missing():
    import queue

    import httpx

    table_html = """
    <html><body>
      <table id="table-primary">
        <tbody>
          <tr class="form-card" data-url="/th/Task/Form/1"><td>ITUPTP-26-00001 Open Case</td></tr>
          <tr class="form-card" data-url="/th/Task/Form/2"><td>ITUPTP-26-00002 Closed Case</td></tr>
          <tr class="form-card" data-url="/th/Task/Form/3"><td>ITUPTP-26-00003 New Case</td></tr>
        </tbody>
      </table>
    </body></html>
    """
    fetched_urls: list[str] = []

    def fake_fetch(url, **kwargs):
        fetched_urls.append(url)
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=table_html, request=httpx.Request("GET", url)
            )
        if url.endswith("/1"):
            return httpx.Response(
                200,
                text='<form class="json-form"><input name="requestnoData" value="ITUPTP-26-00001" /><input name="EmpName" value="Updated Open" /></form>',
                request=httpx.Request("GET", url),
            )
        if url.endswith("/3"):
            return httpx.Response(
                200,
                text='<form class="json-form"><input name="requestnoData" value="ITUPTP-26-00003" /><input name="EmpName" value="Brand New" /></form>',
                request=httpx.Request("GET", url),
            )
        raise AssertionError(f"Closed case should not be re-fetched: {url}")

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={
                "ITUPTP-26-00001": "pending",
                "ITUPTP-26-00002": "completed",
            },
        ),
        patch(
            "app.services.sync.runner.get_open_requests",
            return_value=[
                {"id": 101, "ref_no": "ITUPTP-26-00001", "status": "pending"},
                {"id": 104, "ref_no": "ITUPTP-26-00004", "status": "pending"},
            ],
        ),
        patch(
            "app.services.sync.runner.mark_requests_auto_closed", return_value=1
        ) as mock_auto_close,
        patch(
            "app.services.sync.runner.parse_audit_trails_from_html",
            return_value=[{"seq": 1, "action": "Updated Step", "status": "Pending"}],
        ),
        patch(
            "app.services.sync.runner.save_or_update_batch", return_value=1
        ) as mock_save,
        patch(
            "app.services.sync.runner.save_request_audit_trails", return_value=1
        ) as mock_trails,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    data = completed[0]["data"]
    assert data["scope"] == "all"
    assert data["saved_count"] == 1
    assert data["refreshed_open_count"] == 1
    assert data["skipped_existing"] == 1
    assert data["kept_open_count"] == 1
    assert data["auto_closed_count"] == 1
    assert data["auto_close_skipped_reason"] is None

    # Closed case detail URL (/2) was never fetched; Open (/1) and New (/3) were fetched
    assert any(u.endswith("/1") for u in fetched_urls)
    assert any(u.endswith("/3") for u in fetched_urls)
    assert not any(u.endswith("/2") for u in fetched_urls)

    # save_or_update_batch + audit trails called for Open (/1) and New (/3)
    saved_refs = [c[0][0][0]["Ref No"] for c in mock_save.call_args_list]
    assert saved_refs == ["ITUPTP-26-00001", "ITUPTP-26-00003"]
    trail_refs = [c[0][0] for c in mock_trails.call_args_list]
    assert trail_refs == ["ITUPTP-26-00001", "ITUPTP-26-00003"]

    # Missing open case (id=104) auto-closed with Thai reason & note
    mock_auto_close.assert_called_once_with(
        [104],
        reason="ปิดเคสอัตโนมัติ",
        note="ปิดเคสอัตโนมัติ",
    )


def test_sync_open_case_refetch_failure_keeps_open_and_audit_trails():
    import queue

    import httpx

    table_html = """
    <html><body>
      <table id="table-primary">
        <tbody>
          <tr class="form-card" data-url="/th/Task/Form/1"><td>ITUPTP-26-00001 Open Case</td></tr>
        </tbody>
      </table>
    </body></html>
    """

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=table_html, request=httpx.Request("GET", url)
            )
        return httpx.Response(
            500, text="server error", request=httpx.Request("GET", url)
        )

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={"ITUPTP-26-00001": "pending"},
        ),
        patch(
            "app.services.sync.runner.get_open_requests",
            return_value=[
                {"id": 101, "ref_no": "ITUPTP-26-00001", "status": "pending"}
            ],
        ),
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
        patch("app.services.sync.runner.save_or_update_batch") as mock_save,
        patch("app.services.sync.runner.save_request_audit_trails") as mock_trails,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["kept_open_count"] == 1
    assert completed[0]["data"]["auto_closed_count"] == 0
    mock_auto_close.assert_not_called()
    mock_save.assert_not_called()
    mock_trails.assert_not_called()


def test_sync_closed_case_found_only_after_detail_parse_skips_save():
    import queue

    import httpx

    table_html = """
    <html><body>
      <table id="table-primary">
        <tbody>
          <tr class="form-card" data-url="/th/Task/Form/9"><td>No Ref Visible</td></tr>
        </tbody>
      </table>
    </body></html>
    """
    form_html = '<form class="json-form"><input name="requestnoData" value="ITUPTP-26-00009" /></form>'

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=table_html, request=httpx.Request("GET", url)
            )
        return httpx.Response(200, text=form_html, request=httpx.Request("GET", url))

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={"ITUPTP-26-00009": "completed"},
        ),
        patch("app.services.sync.runner.get_open_requests", return_value=[]),
        patch("app.services.sync.runner.save_or_update_batch") as mock_save,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["skipped_existing"] == 1
    assert completed[0]["data"]["saved_count"] == 0
    mock_save.assert_not_called()


def test_sync_skips_auto_close_on_initial_http_error():
    import queue

    import httpx

    def fake_fetch(url, **kwargs):
        return httpx.Response(
            500, text="Internal Error", request=httpx.Request("GET", url)
        )

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    assert any(e.get("step") == "auto_close_skipped" for e in events)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["auto_closed_count"] == 0
    assert "HTTP 500" in completed[0]["data"]["auto_close_skipped_reason"]
    mock_auto_close.assert_not_called()


def test_sync_skips_auto_close_on_empty_queue_guard():
    import queue

    import httpx

    empty_html = (
        "<html><body><table id='table-primary'><tbody></tbody></table></body></html>"
    )

    def fake_fetch(url, **kwargs):
        return httpx.Response(200, text=empty_html, request=httpx.Request("GET", url))

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["auto_closed_count"] == 0
    assert "empty queue guard" in completed[0]["data"]["auto_close_skipped_reason"]
    mock_auto_close.assert_not_called()


def test_sync_skips_auto_close_on_load_more_error():
    import queue

    import httpx

    empty_table_html = "<html><body><table id='table-primary'></table></body></html>"
    card_page_1 = "".join(
        f'<div class="form-card" data-url="/th/Forms/JsonForm/Form/{i}" '
        f'data-modified="2026-12-01T00:00:00">ITUPTP-26-{10000 + i}</div>'
        for i in range(50)
    )

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=empty_table_html, request=httpx.Request("GET", url)
            )
        if "/th/Task/LoadMore" in url:
            mod = (kwargs.get("params") or {}).get("modified")
            if mod == "2100-01-01T00:00:00":
                return httpx.Response(
                    200, text=card_page_1, request=httpx.Request("GET", url)
                )
            return httpx.Response(
                503, text="timeout", request=httpx.Request("GET", url)
            )
        return httpx.Response(
            200,
            text='<form class="json-form"><input name="requestnoData" value="ITUPTP-26-10000" /></form>',
            request=httpx.Request("GET", url),
        )

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={f"ITUPTP-26-{10000 + i}": "completed" for i in range(50)},
        ) as mock_batch_lookup,
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["auto_closed_count"] == 0
    assert "LoadMore" in completed[0]["data"]["auto_close_skipped_reason"]
    mock_auto_close.assert_not_called()
    # Verified batch lookup used once for all 50 rows on the page (no N+1)
    assert mock_batch_lookup.call_count == 1
    assert len(mock_batch_lookup.call_args[0][0]) == 50


def test_sync_skips_auto_close_on_datatables_ajax_error():
    import queue

    import httpx

    page_html = """
    <html><body>
      <table id="table-primary"><tbody></tbody></table>
      <script>
        $('#table-primary').DataTable({
          ajax: { url: '/th/Task/GetMyTask', type: 'POST' }
        });
      </script>
    </body></html>
    """

    def fake_fetch(url, **kwargs):
        if "/th/Task/MyTask" in url:
            return httpx.Response(
                200, text=page_html, request=httpx.Request("GET", url)
            )
        if "/th/Task/GetMyTask" in url:
            draw = (kwargs.get("data") or {}).get("draw")
            if draw == "1":
                return httpx.Response(
                    200,
                    json={
                        "recordsTotal": 2,
                        "recordsFiltered": 2,
                        "data": [
                            {"dataUrl": "/th/Task/Form/1", "refNo": "ITUPTP-26-20001"}
                        ],
                    },
                    request=httpx.Request("POST", url),
                )
            return httpx.Response(500, text="boom", request=httpx.Request("POST", url))
        return httpx.Response(200, text="", request=httpx.Request("GET", url))

    service = AutomateSyncService(username="u", password="p")
    q: queue.Queue = queue.Queue()

    with (
        patch(
            "app.services.sync.runner.SYNC_TARGETS",
            [("Paolo", "https://automate.paolohospital.com/th/Task/MyTask")],
        ),
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch.object(service.session, "fetch_html", side_effect=fake_fetch),
        patch(
            "app.services.sync.runner.get_existing_request_statuses_by_ref_nos",
            return_value={"ITUPTP-26-20001": "completed"},
        ),
        patch("app.services.sync.runner.mark_requests_auto_closed") as mock_auto_close,
    ):
        service._run_sync_worker(q)

    events = _collect_sync_events(q)
    completed = [e for e in events if e.get("step") == "completed"]
    assert len(completed) == 1
    assert completed[0]["data"]["auto_closed_count"] == 0
    assert "DataTables AJAX" in completed[0]["data"]["auto_close_skipped_reason"]
    mock_auto_close.assert_not_called()


def test_build_sync_targets_strips_trailing_slash():
    from app.services.sync.models import PORTAL_TASK_PATH, build_sync_targets

    targets = build_sync_targets(
        paolo_base_url="https://paolo.example.test/",
        phyathai_base_url="https://phyathai.example.test///",
    )
    assert targets == [
        ("Paolo", f"https://paolo.example.test{PORTAL_TASK_PATH}"),
        ("Phyathai", f"https://phyathai.example.test{PORTAL_TASK_PATH}"),
    ]


def test_build_sync_targets_raises_when_missing():
    from app.services.sync.models import build_sync_targets

    with pytest.raises(RuntimeError) as exc_info:
        build_sync_targets(paolo_base_url="", phyathai_base_url="   ")
    assert "PAOLO_BASE_URL" in str(exc_info.value)
    assert "PHYATHAI_BASE_URL" in str(exc_info.value)


def test_get_cookies_list_does_not_use_hardcoded_domain():
    from app.services.sync.session import AutomateSession

    session = AutomateSession(base_url="", auth_url="", username="u", password="p")
    try:
        session.client.cookies.set("sid", "abc")
        cookies = session.get_cookies_list()
        assert cookies == [{"name": "sid", "value": "abc", "domain": "", "path": "/"}]
    finally:
        session.close()
