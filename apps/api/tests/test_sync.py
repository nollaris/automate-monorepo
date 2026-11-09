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
