"""Business logic for batch PDF form uploads and parsing."""

from __future__ import annotations

import tempfile
from collections.abc import Sequence
from pathlib import Path
from typing import Any, BinaryIO

from .. import database as db
from ..core.exceptions import ValidationError
from ..form_parser import COLUMNS, parse_form_pdf
from ..schemas.upload import UploadResultData
from .pdf_storage import sanitize_pdf_filename, write_validated_pdf_stream
from .sync.patterns import SyncPatternConfigError, load_active_sync_patterns

MAX_UPLOAD_FILE_BYTES = 20 * 1024 * 1024  # 20 MB per PDF


def _write_validated_pdf(
    stream: BinaryIO, raw_filename: str | None, tmpdir_path: Path, index: int
) -> tuple[Path | None, str, str | None]:
    """Validates extension, path containment, PDF magic bytes, and size limit."""
    safe_name = sanitize_pdf_filename(raw_filename)
    resolved_dir = tmpdir_path.resolve()
    saved_path = (resolved_dir / f"{index}_{safe_name}").resolve()
    if not saved_path.is_relative_to(resolved_dir):
        return None, safe_name, f"{safe_name}: Invalid filename"

    try:
        safe_name, _size, _digest = write_validated_pdf_stream(
            stream,
            saved_path,
            safe_name,
            max_bytes=MAX_UPLOAD_FILE_BYTES,
        )
    except ValidationError as exc:
        return None, safe_name, exc.message

    return saved_path, safe_name, None


async def process_pdf_uploads(
    files: Sequence[tuple[BinaryIO, str | None]],
    *,
    actor: dict[str, Any],
) -> UploadResultData:
    if not files:
        raise ValidationError("Please select at least one PDF file")

    try:
        patterns = await load_active_sync_patterns(require_all=False)
        patterns.validate_required(("ref_no_allow",))
    except SyncPatternConfigError as exc:
        raise ValidationError(str(exc)) from exc

    parsed_records = []
    processed_names = []
    errors = []

    with tempfile.TemporaryDirectory() as tmpdir:
        tmpdir_path = Path(tmpdir)
        for idx, (stream, raw_filename) in enumerate(files):
            saved_path, filename, validation_error = _write_validated_pdf(
                stream, raw_filename, tmpdir_path, idx
            )
            if validation_error or saved_path is None:
                errors.append(validation_error or f"{filename}: Invalid file")
                continue

            try:
                record = parse_form_pdf(str(saved_path))
                ref_no = (record.get("Ref No") or "").strip()
                if not patterns.is_allowed_ref_no(ref_no):
                    display_ref = (
                        ref_no if ref_no and ref_no != "No Data" else "No Ref No"
                    )
                    errors.append(
                        f"{filename}: Skipped ({display_ref} is not allowed by active ref_no_allow patterns)"
                    )
                    continue
                if (
                    record.get("Ref No")
                    or record.get("ชื่อผู้ขอ (ภาษาไทย)")
                    or record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)")
                    or record.get("รหัสพนักงานผู้ขอ")
                    or record.get("เลขที่บัตรประชาชน")
                ):
                    parsed_records.append(record)
                    processed_names.append(filename)
                else:
                    errors.append(f"{filename}: Valid form data not detected")
            except Exception as e:
                errors.append(f"{filename}: Processing error ({str(e)})")

    if not parsed_records:
        msg = "Could not extract valid data from the uploaded file(s)"
        if errors:
            msg += ": " + "; ".join(errors)
        raise ValidationError(msg)

    saved_count = await db.save_or_update_batch(parsed_records)
    all_records = await db.get_all_records()

    await db.record_audit_log(
        action="REQUEST_UPLOAD_PDF",
        user_id=actor.get("id"),
        username=actor.get("username", ""),
        role=actor.get("role", ""),
        target_type="upload",
        target_id=f"{saved_count} records",
        details={
            "saved_count": saved_count,
            "files": processed_names,
            "errors": errors,
        },
        status="success",
    )

    return UploadResultData(
        saved_count=saved_count,
        total_records=len(all_records),
        processed_files=processed_names,
        errors=errors,
        records=all_records,
        columns=COLUMNS,
    )
