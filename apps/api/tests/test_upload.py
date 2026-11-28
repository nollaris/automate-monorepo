"""Security and validation tests for PDF upload endpoint."""

import os
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


@pytest.fixture
def operator_headers():
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
    "malicious_name",
    [
        "../../escaped_poc.pdf",
        "..\\..\\win_escaped_poc.pdf",
        "/tmp/abs_escaped_poc.pdf",
    ],
)
def test_upload_sanitizes_path_traversal_filenames(operator_headers, malicious_name):
    seen_paths: list[Path] = []

    def fake_parse(path: str):
        p = Path(path)
        seen_paths.append(p)
        return {
            "Ref No": "ITUPYT-26-90001",
            "ชื่อผู้ขอ (ภาษาไทย)": "ทดสอบ ระบบ",
        }

    with (
        patch("app.routers.upload.parse_form_pdf", side_effect=fake_parse),
        patch("app.routers.upload.db.save_or_update_batch", return_value=1),
        patch("app.routers.upload.db.get_all_records", return_value=[]),
        patch("app.routers.upload.db.record_audit_log"),
    ):
        res = client.post(
            "/api/v1/uploads",
            files=[
                ("pdf_files", (malicious_name, b"%PDF-1.4 sample", "application/pdf"))
            ],
            headers=operator_headers,
        )

    assert res.status_code == 200
    assert len(seen_paths) == 1
    assert ".." not in seen_paths[0].parts
    assert seen_paths[0].name.endswith(".pdf")
    assert not os.path.exists("escaped_poc.pdf")
    assert not os.path.exists("win_escaped_poc.pdf")


def test_upload_rejects_invalid_pdf_magic_bytes(operator_headers):
    with patch("app.routers.upload.parse_form_pdf") as mock_parse:
        res = client.post(
            "/api/v1/uploads",
            files=[
                ("pdf_files", ("fake.pdf", b"MZ\x90\x00not-a-pdf", "application/pdf"))
            ],
            headers=operator_headers,
        )

    assert res.status_code == 400
    assert "Invalid PDF file signature" in res.json()["error"]["message"]
    mock_parse.assert_not_called()


def test_upload_rejects_oversized_file(operator_headers, monkeypatch):
    monkeypatch.setattr("app.routers.upload.MAX_UPLOAD_FILE_BYTES", 32)
    with patch("app.routers.upload.parse_form_pdf") as mock_parse:
        res = client.post(
            "/api/v1/uploads",
            files=[
                ("pdf_files", ("big.pdf", b"%PDF-1.4 " + b"A" * 64, "application/pdf"))
            ],
            headers=operator_headers,
        )

    assert res.status_code == 400
    assert "maximum size limit" in res.json()["error"]["message"]
    mock_parse.assert_not_called()


def test_upload_rejects_empty_file(operator_headers):
    with patch("app.routers.upload.parse_form_pdf") as mock_parse:
        res = client.post(
            "/api/v1/uploads",
            files=[("pdf_files", ("empty.pdf", b"", "application/pdf"))],
            headers=operator_headers,
        )

    assert res.status_code == 400
    assert "Empty file" in res.json()["error"]["message"]
    mock_parse.assert_not_called()
