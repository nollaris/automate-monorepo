"""Citizen ID encryption and HMAC helpers (PDPA)."""

import base64
import hashlib
import hmac
import re

from cryptography.fernet import Fernet, InvalidToken

from .. import config


def _resolve_pepper_bytes() -> bytes:
    """Derives citizen ID HMAC key bytes deterministically from SECRET_KEY."""
    derived = hmac.new(
        config.SECRET_KEY.encode("utf-8"), b"citizen_id_pepper_v1", hashlib.sha256
    ).hexdigest()
    return derived.encode("utf-8")


def _get_citizen_id_fernet() -> Fernet:
    """Derives a Fernet encryption key deterministically from SECRET_KEY."""
    key_bytes = hmac.new(
        config.SECRET_KEY.encode("utf-8"), b"citizen_id_enc_v1", hashlib.sha256
    ).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


def encrypt_citizen_id(raw_citizen_id: str | None) -> str | None:
    """Encrypts citizen_id for at-rest storage; never returns plaintext."""
    if not raw_citizen_id:
        return None
    return (
        _get_citizen_id_fernet().encrypt(raw_citizen_id.encode("utf-8")).decode("utf-8")
    )


def decrypt_citizen_id(encrypted_citizen_id: str | None) -> str | None:
    """Decrypts stored citizen_id for authorized backend responses."""
    if not encrypted_citizen_id:
        return None
    try:
        return (
            _get_citizen_id_fernet()
            .decrypt(encrypted_citizen_id.encode("utf-8"))
            .decode("utf-8")
        )
    except InvalidToken:
        return None


def _get_portal_secret_fernet() -> Fernet:
    """Derives a Fernet encryption key for portal sync credentials from SECRET_KEY."""
    key_bytes = hmac.new(
        config.SECRET_KEY.encode("utf-8"), b"portal_secret_enc_v1", hashlib.sha256
    ).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


def encrypt_portal_password(raw_password: str | None) -> str | None:
    """Encrypts portal password for at-rest storage."""
    if not raw_password:
        return None
    return (
        _get_portal_secret_fernet()
        .encrypt(raw_password.encode("utf-8"))
        .decode("utf-8")
    )


def decrypt_portal_password(encrypted_password: str | None) -> str | None:
    """Decrypts stored portal password for internal auto-sync scheduler use."""
    if not encrypted_password:
        return None
    try:
        return (
            _get_portal_secret_fernet()
            .decrypt(encrypted_password.encode("utf-8"))
            .decode("utf-8")
        )
    except InvalidToken:
        return None


def compute_citizen_id_hmac(
    raw_citizen_id: str | None,
) -> tuple[str | None, str | None]:
    """
    Computes PDPA-safe (citizen_id_hash, citizen_id_last4) from raw citizen ID input.
    Returns (None, None) when blank or all zeros.
    """
    if not raw_citizen_id:
        return None, None
    digits = re.sub(r"\D", "", str(raw_citizen_id))
    if not digits or set(digits) == {"0"}:
        return None, None
    digest = hmac.new(
        _resolve_pepper_bytes(), digits.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    last4 = digits[-4:] if len(digits) >= 4 else None
    return digest, last4
