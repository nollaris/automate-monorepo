"""Validated PDF upload and private storage helpers for urgent requests."""

from __future__ import annotations

import hashlib
import re
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from ..core.config import get_settings
from ..core.exceptions import NotFoundError, ValidationError

CHUNK_SIZE = 64 * 1024
_PDF_MAGIC = b"%PDF-"
_STORAGE_KEY_RE = re.compile(r"^[0-9a-f]{32}\.pdf$")
_TEMP_TOKEN_RE = re.compile(r"^[0-9a-f]{32}$")


@dataclass(frozen=True)
class StoredPdfInfo:
    storage_key: str
    original_name: str
    size_bytes: int
    sha256: str


def sanitize_pdf_filename(raw_filename: str | None) -> str:
    """Extracts a safe basename from a client-supplied filename."""
    normalized = (raw_filename or "uploaded.pdf").replace("\\", "/")
    name = Path(normalized).name.strip()
    if not name or name in {".", ".."}:
        return "uploaded.pdf"
    # Strip control characters and quotes for safe Content-Disposition headers
    name = re.sub(r'[\x00-\x1f\x7f"\\]', "_", name)
    return name[:200] if len(name) > 200 else name


def _get_storage_root() -> Path:
    root = Path(get_settings().URGENT_PDF_STORAGE_DIR).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _get_temp_root() -> Path:
    temp_root = (_get_storage_root() / "_tmp").resolve()
    temp_root.mkdir(parents=True, exist_ok=True)
    return temp_root


def _assert_contained(root: Path, candidate: Path) -> Path:
    resolved_root = root.resolve()
    resolved = candidate.resolve()
    if not resolved.is_relative_to(resolved_root):
        raise ValidationError("Invalid file path")
    return resolved


def write_validated_pdf_stream(
    stream: BinaryIO,
    dest_path: Path,
    raw_filename: str | None,
    *,
    max_bytes: int | None = None,
) -> tuple[str, int, str]:
    """
    Validates extension, PDF magic bytes, non-empty body, and size limit while streaming to disk.
    Returns (safe_original_name, size_bytes, sha256_hex).
    """
    limit = max_bytes if max_bytes is not None else get_settings().URGENT_PDF_MAX_BYTES
    safe_name = sanitize_pdf_filename(raw_filename)
    if not safe_name.lower().endswith(".pdf"):
        raise ValidationError(f"{safe_name}: Only PDF files (.pdf) are allowed")

    total_bytes = 0
    header_checked = False
    hasher = hashlib.sha256()

    try:
        with open(dest_path, "wb") as out:
            while True:
                chunk = stream.read(CHUNK_SIZE)
                if not chunk:
                    break
                if not header_checked:
                    header_checked = True
                    if not chunk.startswith(_PDF_MAGIC):
                        raise ValidationError(
                            f"{safe_name}: Invalid PDF file signature"
                        )
                total_bytes += len(chunk)
                if total_bytes > limit:
                    max_mb = max(1, limit // (1024 * 1024))
                    raise ValidationError(
                        f"{safe_name}: File exceeds maximum size limit ({max_mb} MB)"
                    )
                hasher.update(chunk)
                out.write(chunk)
    except Exception:
        dest_path.unlink(missing_ok=True)
        raise

    if total_bytes == 0:
        dest_path.unlink(missing_ok=True)
        raise ValidationError(f"{safe_name}: Empty file")

    return safe_name, total_bytes, hasher.hexdigest()


def save_temp_pdf(
    stream: BinaryIO, raw_filename: str | None
) -> tuple[str, StoredPdfInfo]:
    """Saves a validated PDF into the temporary staging area and returns (temp_token, info)."""
    cleanup_expired_temp_pdfs()
    token = uuid.uuid4().hex
    temp_root = _get_temp_root()
    dest = _assert_contained(temp_root, temp_root / f"{token}.pdf")
    safe_name, size_bytes, sha256 = write_validated_pdf_stream(
        stream, dest, raw_filename
    )
    return token, StoredPdfInfo(
        storage_key=f"{token}.pdf",
        original_name=safe_name,
        size_bytes=size_bytes,
        sha256=sha256,
    )


def get_temp_pdf_path(temp_token: str) -> Path:
    if not _TEMP_TOKEN_RE.match(temp_token or ""):
        raise ValidationError("Invalid PDF upload token")
    temp_root = _get_temp_root()
    path = _assert_contained(temp_root, temp_root / f"{temp_token}.pdf")
    if not path.is_file():
        raise NotFoundError("Uploaded PDF draft has expired or was not found")
    return path


def promote_temp_pdf(
    temp_token: str, original_name: str | None = None
) -> StoredPdfInfo:
    """Moves a validated temp PDF into permanent private storage under a fresh UUID key."""
    src = get_temp_pdf_path(temp_token)
    storage_root = _get_storage_root()
    storage_key = f"{uuid.uuid4().hex}.pdf"
    dest = _assert_contained(storage_root, storage_root / storage_key)

    hasher = hashlib.sha256()
    size_bytes = 0
    with open(src, "rb") as f:
        while chunk := f.read(CHUNK_SIZE):
            size_bytes += len(chunk)
            hasher.update(chunk)
    src.replace(dest)

    return StoredPdfInfo(
        storage_key=storage_key,
        original_name=sanitize_pdf_filename(original_name),
        size_bytes=size_bytes,
        sha256=hasher.hexdigest(),
    )


def store_pdf_upload(stream: BinaryIO, raw_filename: str | None) -> StoredPdfInfo:
    """Directly validates and stores a PDF into permanent private storage."""
    storage_root = _get_storage_root()
    storage_key = f"{uuid.uuid4().hex}.pdf"
    dest = _assert_contained(storage_root, storage_root / storage_key)
    safe_name, size_bytes, sha256 = write_validated_pdf_stream(
        stream, dest, raw_filename
    )
    return StoredPdfInfo(
        storage_key=storage_key,
        original_name=safe_name,
        size_bytes=size_bytes,
        sha256=sha256,
    )


def resolve_stored_pdf_path(storage_key: str) -> Path:
    if not _STORAGE_KEY_RE.match(storage_key or ""):
        raise NotFoundError("PDF file not found")
    storage_root = _get_storage_root()
    path = _assert_contained(storage_root, storage_root / storage_key)
    if not path.is_file():
        raise NotFoundError("PDF file not found on storage")
    return path


def delete_pdf_file(storage_key: str | None) -> None:
    if not storage_key or not _STORAGE_KEY_RE.match(storage_key):
        return
    try:
        storage_root = _get_storage_root()
        path = _assert_contained(storage_root, storage_root / storage_key)
        path.unlink(missing_ok=True)
    except Exception:
        pass


def cleanup_expired_temp_pdfs() -> int:
    ttl_seconds = max(5, get_settings().URGENT_PDF_TEMP_TTL_MINUTES) * 60
    cutoff = time.time() - ttl_seconds
    deleted = 0
    temp_root = _get_temp_root()
    for p in temp_root.glob("*.pdf"):
        try:
            if p.stat().st_mtime < cutoff:
                p.unlink(missing_ok=True)
                deleted += 1
        except Exception:
            continue
    return deleted
