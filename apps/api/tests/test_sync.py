import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.automate_sync_service import parse_printable_html

client = TestClient(app)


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


def test_get_sync_scopes_unauthorized():
    res = client.get("/api/v1/sync/scopes")
    assert res.status_code == 401


def test_get_sync_scopes_success(auth_headers):
    res = client.get("/api/v1/sync/scopes", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data) == 3
    keys = [item["key"] for item in data]
    assert "phyathai" in keys
    assert "paolo" in keys
    assert "prasit" not in keys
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
        "app.routers.sync.AutomateSyncService.run_sync_stream",
        mock_stream,
    ):
        res = client.post(
            "/api/v1/sync/paolo",
            json={"hospital": "paolo", "username": "u", "password": "p"},
            headers=auth_headers,
        )
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        body = res.text
        assert "data: {" in body
        assert "Authenticating..." in body
        assert "completed" in body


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
    assert (
        client.post(
            "/api/v1/sync/jobs",
            json={"hospital": "nope", "username": "u", "password": "p"},
            headers=auth_headers,
        ).status_code
        == 400
    )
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
        modal_html, hospital_hint="Phyathai", dom_controls=dom_controls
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

    record = parse_printable_html(html, hospital_hint="Phyathai")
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
    from unittest.mock import MagicMock

    def make_row(text: str):
        row = MagicMock()
        row.inner_text.return_value = text
        row.get_attribute.return_value = ""
        row.query_selector.return_value = None
        return row

    row_itn_visible = make_row("ITNPYT-26-00001 Request ITN")
    row_itu_valid = make_row("ITUPYT-26-00002 Request ITU")
    row_no_ref_in_row = make_row("No ref visible in row")
    rows = [row_itn_visible, row_itu_valid, row_no_ref_in_row]

    mock_page = MagicMock()
    mock_page.url = "https://automate.paolohospital.com/th/Task/MyTask"
    mock_page.title.return_value = "MyTask"
    mock_page.content.return_value = "<html><body><table></table></body></html>"

    def query_selector(sel):
        if sel == "#table-primary":
            return None
        if sel == "li#table-primary_next:not(.disabled) a":
            return None
        return None

    mock_page.query_selector.side_effect = query_selector
    mock_page.query_selector_all.return_value = rows
    mock_page.wait_for_selector.return_value = MagicMock()

    mock_context = MagicMock()
    mock_context.new_page.return_value = mock_page
    mock_browser = MagicMock()
    mock_browser.new_context.return_value = mock_context
    mock_p = MagicMock()
    mock_p.chromium.launch.return_value = mock_browser
    mock_pw_cm = MagicMock()
    mock_pw_cm.__enter__.return_value = mock_p
    mock_pw_cm.__exit__.return_value = False

    parse_results = iter(
        [
            {"Ref No": "ITUPYT-26-00002", "ชื่อผู้ขอ (ภาษาไทย)": "สมหญิง"},
            {"Ref No": "ITNPYT-26-00099", "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย"},
        ]
    )

    service = AutomateSyncService(username="u", password="p", hospital_scope="paolo")
    q: queue.Queue = queue.Queue()

    with (
        patch.object(service.session, "login", return_value=(True, "ok")),
        patch("playwright.sync_api.sync_playwright", return_value=mock_pw_cm),
        patch(
            "app.services.automate_sync_service.get_record_by_ref_no", return_value=None
        ),
        patch(
            "app.services.automate_sync_service.extract_modal_data",
            return_value=("<html>form</html>", {}),
        ),
        patch(
            "app.services.automate_sync_service.parse_printable_html",
            side_effect=lambda *a, **kw: next(parse_results),
        ),
        patch(
            "app.services.automate_sync_service.parse_audit_trails_from_html",
            return_value=[],
        ),
        patch(
            "app.services.automate_sync_service.save_or_update_batch", return_value=1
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
