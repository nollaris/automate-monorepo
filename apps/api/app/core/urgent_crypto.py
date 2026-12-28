"""AES-256-GCM encryption helpers for urgent request temporary passwords."""

from __future__ import annotations

import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import get_settings
from .exceptions import AppError

KEY_VERSION = "v1"
_NONCE_SIZE = 12
_KEY_SIZE = 32  # 256-bit


class UrgentCryptoConfigError(AppError):
    """Raised when URGENT_PASSWORD_KEY is missing or invalid."""

    status_code = 500
    error_code = "URGENT_CRYPTO_NOT_CONFIGURED"
    default_message = (
        "URGENT_PASSWORD_KEY is not configured. Please contact system administrator."
    )


def _load_key_bytes(raw_key: str | None = None) -> bytes:
    """Decodes a 32-byte AES-256 key from base64 or hex. Never falls back to SECRET_KEY."""
    value = (
        raw_key if raw_key is not None else get_settings().URGENT_PASSWORD_KEY
    ).strip()
    if not value:
        raise UrgentCryptoConfigError()

    # Try hex (64 hex chars -> 32 bytes)
    if len(value) == _KEY_SIZE * 2:
        try:
            decoded_hex = bytes.fromhex(value)
            if len(decoded_hex) == _KEY_SIZE:
                return decoded_hex
        except ValueError:
            pass

    # Try standard / urlsafe base64
    padded = value + "=" * (-len(value) % 4)
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            decoded = (
                decoder(padded, validate=True)
                if decoder is base64.b64decode
                else decoder(padded)
            )
            if len(decoded) == _KEY_SIZE:
                return decoded
        except (binascii.Error, ValueError):
            continue

    raise UrgentCryptoConfigError(
        "URGENT_PASSWORD_KEY must decode to exactly 32 bytes (base64 or 64-char hex)."
    )


def validate_urgent_key(raw_key: str | None = None) -> None:
    """Validates that URGENT_PASSWORD_KEY is configured and decodes to 32 bytes."""
    _load_key_bytes(raw_key)


def _build_aad(urgent_request_id: int, key_version: str = KEY_VERSION) -> bytes:
    return f"urgent:{urgent_request_id}:{key_version}".encode()


def encrypt_urgent_password(
    plaintext: str,
    urgent_request_id: int,
    *,
    key_override: str | None = None,
) -> tuple[bytes, str]:
    """
    Encrypts a plaintext password with AES-256-GCM bound to urgent_request_id via AAD.
    Returns (nonce_12B + ciphertext_and_tag, key_version).
    """
    if not plaintext:
        raise ValueError("Password plaintext must not be empty")
    key = _load_key_bytes(key_override)
    nonce = os.urandom(_NONCE_SIZE)
    aad = _build_aad(urgent_request_id, KEY_VERSION)
    aesgcm = AESGCM(key)
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), aad)
    return nonce + ciphertext, KEY_VERSION


def decrypt_urgent_password(
    blob: bytes | memoryview,
    urgent_request_id: int,
    key_version: str = KEY_VERSION,
    *,
    key_override: str | None = None,
) -> str:
    """
    Decrypts an AES-256-GCM blob previously produced by encrypt_urgent_password.
    Raises InvalidTag if ciphertext, nonce, or AAD (urgent_request_id) was tampered with.
    """
    if key_version != KEY_VERSION:
        raise UrgentCryptoConfigError(
            f"Unsupported urgent password key version: {key_version}"
        )
    data = bytes(blob)
    if len(data) <= _NONCE_SIZE + 16:
        raise ValueError("Invalid encrypted password payload length")
    key = _load_key_bytes(key_override)
    nonce = data[:_NONCE_SIZE]
    ciphertext = data[_NONCE_SIZE:]
    aad = _build_aad(urgent_request_id, key_version)
    aesgcm = AESGCM(key)
    try:
        plain_bytes = aesgcm.decrypt(nonce, ciphertext, aad)
    except InvalidTag:
        raise
    return plain_bytes.decode("utf-8")
