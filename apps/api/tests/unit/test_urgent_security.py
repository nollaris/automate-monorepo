"""Unit tests for urgent request AES-256-GCM crypto and PDF validation."""

import base64
import io
import os
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidTag

from app.core.exceptions import ValidationError
from app.core.urgent_crypto import (
    UrgentCryptoConfigError,
    decrypt_urgent_password,
    encrypt_urgent_password,
)
from app.services import urgent_service
from app.services.pdf_storage import (
    StoredPdfInfo,
    sanitize_pdf_filename,
    write_validated_pdf_stream,
)


def _b64_key() -> str:
    return base64.b64encode(os.urandom(32)).decode("ascii")


def test_aes_gcm_roundtrip_and_unique_nonce():
    key = _b64_key()
    blob1, ver1 = encrypt_urgent_password("S3cr3t!Pass", 101, key_override=key)
    blob2, ver2 = encrypt_urgent_password("S3cr3t!Pass", 101, key_override=key)
    assert ver1 == "v1"
    assert ver2 == "v1"
    assert blob1 != blob2  # Random 96-bit nonce per encryption
    assert decrypt_urgent_password(blob1, 101, ver1, key_override=key) == "S3cr3t!Pass"
    assert decrypt_urgent_password(blob2, 101, ver2, key_override=key) == "S3cr3t!Pass"


def test_aes_gcm_aad_prevents_cross_row_swap():
    key = _b64_key()
    blob, ver = encrypt_urgent_password("RowOneSecret", 1, key_override=key)
    with pytest.raises(InvalidTag):
        decrypt_urgent_password(blob, 2, ver, key_override=key)


def test_aes_gcm_hex_key_supported():
    hex_key = os.urandom(32).hex()
    blob, ver = encrypt_urgent_password("HexKeyTest!", 7, key_override=hex_key)
    assert decrypt_urgent_password(blob, 7, ver, key_override=hex_key) == "HexKeyTest!"


def test_aes_gcm_missing_or_short_key_fails_closed():
    with pytest.raises(UrgentCryptoConfigError):
        encrypt_urgent_password("abc", 1, key_override="")
    with pytest.raises(UrgentCryptoConfigError):
        encrypt_urgent_password("abc", 1, key_override="too-short")


def test_sanitize_pdf_filename_strips_traversal_and_quotes():
    assert sanitize_pdf_filename("../../evil/test.pdf") == "test.pdf"
    assert sanitize_pdf_filename(r"C:\Windows\Temp\form.pdf") == "form.pdf"
    assert '"' not in sanitize_pdf_filename('bad"name.pdf')


def test_write_validated_pdf_stream_checks_magic_size_and_empty(tmp_path: Path):
    dest = tmp_path / "ok.pdf"
    name, size, digest = write_validated_pdf_stream(
        io.BytesIO(b"%PDF-1.7\nhello"), dest, "request.pdf", max_bytes=1024
    )
    assert name == "request.pdf"
    assert size > 0
    assert len(digest) == 64

    with pytest.raises(ValidationError):
        write_validated_pdf_stream(
            io.BytesIO(b"%PDF-1.7\n"), tmp_path / "bad.txt", "bad.txt", max_bytes=1024
        )

    with pytest.raises(ValidationError):
        write_validated_pdf_stream(
            io.BytesIO(b"NOTPDF"), tmp_path / "fake.pdf", "fake.pdf", max_bytes=1024
        )

    with pytest.raises(ValidationError):
        write_validated_pdf_stream(
            io.BytesIO(b"%PDF-1.7\n" + b"x" * 2048),
            tmp_path / "big.pdf",
            "big.pdf",
            max_bytes=1024,
        )

    with pytest.raises(ValidationError):
        write_validated_pdf_stream(
            io.BytesIO(b""), tmp_path / "empty.pdf", "empty.pdf", max_bytes=1024
        )


async def test_parse_pdf_draft_maps_accounts_hospitals_and_cleans_no_data(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    fake_pdf = tmp_path / "draft.pdf"
    fake_pdf.write_bytes(b"%PDF-1.7\n")
    matched_calls: list[list[str]] = []

    monkeypatch.setattr(
        urgent_service.pdf_storage,
        "save_temp_pdf",
        lambda _stream, _name: (
            "a" * 32,
            StoredPdfInfo(
                storage_key="a" * 32 + ".pdf",
                original_name="form.pdf",
                size_bytes=9,
                sha256="0" * 64,
            ),
        ),
    )
    monkeypatch.setattr(
        urgent_service.pdf_storage,
        "get_temp_pdf_path",
        lambda _token: fake_pdf,
    )
    monkeypatch.setattr(
        urgent_service,
        "parse_form_pdf",
        lambda _path: {
            "ประเภทการขอ": "ขอ Username",
            "ชื่อผู้ขอ (ภาษาไทย)": "นายสมชาย ใจดี",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "No Data",
            "รหัสพนักงานผู้ขอ": "123456",
            "ตำแหน่ง": "No Data",
            "สังกัด": "No Data",
            "ฝ่าย": "IT",
            "แผนก": "No Data",
            "ข้อมูลเพิ่มเติม": "No Data",
            "โรงพยาบาล": "รพ. พญาไท 1, รพ. เปาโล พหลโยธิน",
            "Domain Phyathai (AD)": "Y",
            "E-mail (มีค่าใช้จ่าย)": "Y",
            "External Web App": "",
            "Internet": "",
            "VPN (เฉพาะรังสีแพทย์)": "",
        },
    )

    async def _fake_match(labels: list[str]) -> list[int]:
        matched_calls.append(labels)
        return [1, 2]

    async def _fake_audit(*args, **kwargs):
        return None

    monkeypatch.setattr(urgent_service, "match_hospital_ids_by_labels", _fake_match)
    monkeypatch.setattr(urgent_service, "_audit", _fake_audit)

    result = await urgent_service.parse_pdf_draft(
        io.BytesIO(b"%PDF-1.7\n"),
        "form.pdf",
        {"id": 1, "username": "admin", "role": "admin"},
    )

    assert result["parsed_ok"] is True
    assert result["warnings"] == []
    assert result["name_th"] == "นายสมชาย ใจดี"
    assert result["name_en"] == ""
    assert result["position"] == ""
    assert result["department"] == ""
    assert result["additional_info"] == ""
    assert result["division"] == "IT"
    assert result["hospital_labels"] == ["รพ. พญาไท 1", "รพ. เปาโล พหลโยธิน"]
    assert result["hospital_ids"] == [1, 2]
    assert matched_calls == [["รพ. พญาไท 1", "รพ. เปาโล พหลโยธิน"]]
    assert result["account_codes"] == ["AD", "EMAIL"]


async def test_parse_pdf_draft_treats_all_no_data_as_unparsed(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    fake_pdf = tmp_path / "blank.pdf"
    fake_pdf.write_bytes(b"%PDF-1.7\n")

    monkeypatch.setattr(
        urgent_service.pdf_storage,
        "save_temp_pdf",
        lambda _stream, _name: (
            "b" * 32,
            StoredPdfInfo(
                storage_key="b" * 32 + ".pdf",
                original_name="blank.pdf",
                size_bytes=9,
                sha256="0" * 64,
            ),
        ),
    )
    monkeypatch.setattr(
        urgent_service.pdf_storage,
        "get_temp_pdf_path",
        lambda _token: fake_pdf,
    )
    monkeypatch.setattr(
        urgent_service,
        "parse_form_pdf",
        lambda _path: {
            "ประเภทการขอ": "No Data",
            "ชื่อผู้ขอ (ภาษาไทย)": "No Data",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)": "No Data",
            "รหัสพนักงานผู้ขอ": "No Data",
            "ตำแหน่ง": "No Data",
            "สังกัด": "No Data",
            "ฝ่าย": "No Data",
            "แผนก": "No Data",
            "ข้อมูลเพิ่มเติม": "No Data",
            "โรงพยาบาล": "No Data",
            "Domain Phyathai (AD)": "",
            "E-mail (มีค่าใช้จ่าย)": "",
            "External Web App": "",
            "Internet": "",
            "VPN (เฉพาะรังสีแพทย์)": "",
        },
    )

    async def _fake_audit(*args, **kwargs):
        return None

    monkeypatch.setattr(urgent_service, "_audit", _fake_audit)

    result = await urgent_service.parse_pdf_draft(
        io.BytesIO(b"%PDF-1.7\n"),
        "blank.pdf",
        {"id": 1, "username": "admin", "role": "admin"},
    )

    assert result["parsed_ok"] is False
    assert result["warnings"] == ["ไม่พบข้อมูลหลักในไฟล์ PDF กรุณากรอกข้อมูลด้วยตนเอง"]
    assert result["name_th"] == ""
    assert result["hospital_labels"] == []
    assert result["hospital_ids"] == []
    assert result["account_codes"] == []
