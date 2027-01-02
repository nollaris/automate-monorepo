"""Citizen ID encryption, portal credential encryption, and HMAC helpers (PDPA)."""

import base64
import hashlib
import hmac
import re

from cryptography.fernet import Fernet, InvalidToken

from ..core.config import get_settings


def _get_citizen_id_secret() -> str:
    s = get_settings()
    return s.CITIZEN_ID_KEY.strip() or s.SECRET_KEY


def _get_portal_secret() -> str:
    s = get_settings()
    return s.PORTAL_SECRET_KEY.strip() or s.SECRET_KEY


def _derive_fernet(secret: str, purpose: bytes) -> Fernet:
    key_bytes = hmac.new(secret.encode("utf-8"), purpose, hashlib.sha256).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


def _resolve_pepper_bytes(secret_override: str | None = None) -> bytes:
    """Derives citizen ID HMAC key bytes deterministically from CITIZEN_ID_KEY (or SECRET_KEY)."""
    secret = secret_override or _get_citizen_id_secret()
    derived = hmac.new(
        secret.encode("utf-8"), b"citizen_id_pepper_v1", hashlib.sha256
    ).hexdigest()
    return derived.encode("utf-8")


def _get_citizen_id_fernet(secret_override: str | None = None) -> Fernet:
    """Derives a Fernet encryption key deterministically from CITIZEN_ID_KEY (or SECRET_KEY)."""
    return _derive_fernet(
        secret_override or _get_citizen_id_secret(), b"citizen_id_enc_v1"
    )


def encrypt_citizen_id(raw_citizen_id: str | None) -> str | None:
    """Encrypts citizen_id for at-rest storage; never returns plaintext."""
    if not raw_citizen_id:
        return None
    return (
        _get_citizen_id_fernet().encrypt(raw_citizen_id.encode("utf-8")).decode("utf-8")
    )


def decrypt_citizen_id(encrypted_citizen_id: str | None) -> str | None:
    """Decrypts stored citizen_id, falling back to SECRET_KEY during key rotation."""
    if not encrypted_citizen_id:
        return None
    token = encrypted_citizen_id.encode("utf-8")
    primary_secret = _get_citizen_id_secret()
    try:
        return _get_citizen_id_fernet(primary_secret).decrypt(token).decode("utf-8")
    except InvalidToken:
        fallback_secret = get_settings().SECRET_KEY
        if fallback_secret and fallback_secret != primary_secret:
            try:
                return (
                    _get_citizen_id_fernet(fallback_secret)
                    .decrypt(token)
                    .decode("utf-8")
                )
            except InvalidToken:
                return None
        return None


def _get_portal_secret_fernet(secret_override: str | None = None) -> Fernet:
    """Derives a Fernet encryption key for portal sync credentials."""
    return _derive_fernet(
        secret_override or _get_portal_secret(), b"portal_secret_enc_v1"
    )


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
    """Decrypts stored portal password, falling back to SECRET_KEY during rotation."""
    if not encrypted_password:
        return None
    token = encrypted_password.encode("utf-8")
    primary_secret = _get_portal_secret()
    try:
        return _get_portal_secret_fernet(primary_secret).decrypt(token).decode("utf-8")
    except InvalidToken:
        fallback_secret = get_settings().SECRET_KEY
        if fallback_secret and fallback_secret != primary_secret:
            try:
                return (
                    _get_portal_secret_fernet(fallback_secret)
                    .decrypt(token)
                    .decode("utf-8")
                )
            except InvalidToken:
                return None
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
