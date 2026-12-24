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
from app.services.pdf_storage import (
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
