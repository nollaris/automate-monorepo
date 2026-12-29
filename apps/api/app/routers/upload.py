import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from .. import database as db
from ..core.exceptions import ValidationError
from ..core.rate_limit import upload_rate_limit
from ..dependencies import require_role
from ..form_parser import COLUMNS, is_allowed_ref_no, parse_form_pdf
from ..schemas.common import ApiResponse, api_success
from ..schemas.upload import UploadResultData
from ..services.pdf_storage import sanitize_pdf_filename, write_validated_pdf_stream

router = APIRouter(prefix="/api/v1/uploads", tags=["uploads"])

MAX_UPLOAD_FILE_BYTES = 20 * 1024 * 1024  # 20 MB per PDF


def _write_validated_pdf(
    upload: UploadFile, tmpdir_path: Path, index: int
) -> tuple[Path | None, str, str | None]:
    """
    Validates extension, path containment, PDF magic bytes, and size limit.
    Returns (saved_path, display_filename, error_message).
    """
    safe_name = sanitize_pdf_filename(upload.filename)
    resolved_dir = tmpdir_path.resolve()
    saved_path = (resolved_dir / f"{index}_{safe_name}").resolve()
    if not saved_path.is_relative_to(resolved_dir):
        return None, safe_name, f"{safe_name}: Invalid filename"

    try:
        safe_name, _size, _digest = write_validated_pdf_stream(
            upload.file,
            saved_path,
            safe_name,
            max_bytes=MAX_UPLOAD_FILE_BYTES,
        )
    except ValidationError as exc:
        return None, safe_name, exc.message

    return saved_path, safe_name, None


@router.post(
    "",
    response_model=ApiResponse[UploadResultData],
    dependencies=[Depends(upload_rate_limit)],
)
@router.post(
    "/",
    response_model=ApiResponse[UploadResultData],
    dependencies=[Depends(upload_rate_limit)],
)
def upload_pdf(
    pdf_files: list[UploadFile] = File(...),
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    if not pdf_files or len(pdf_files) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select at least one PDF file",
        )

    parsed_records = []
    processed_names = []
    errors = []

    with tempfile.TemporaryDirectory() as tmpdir:
        tmpdir_path = Path(tmpdir)
        for idx, f in enumerate(pdf_files):
            saved_path, filename, validation_error = _write_validated_pdf(
                f, tmpdir_path, idx
            )
            if validation_error or saved_path is None:
                errors.append(validation_error or f"{filename}: Invalid file")
                continue

            try:
                record = parse_form_pdf(str(saved_path))
                ref_no = (record.get("Ref No") or "").strip()
                if not is_allowed_ref_no(ref_no):
                    display_ref = (
                        ref_no if ref_no and ref_no != "No Data" else "No Ref No"
                    )
                    errors.append(
                        f"{filename}: Skipped ({display_ref} does not start with ITU)"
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
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=msg,
        )

    saved_count = db.save_or_update_batch(parsed_records)
    all_records = db.get_all_records()

    db.record_audit_log(
        action="REQUEST_UPLOAD_PDF",
        user_id=user.get("id"),
        username=user.get("username", ""),
        role=user.get("role", ""),
        target_type="upload",
        target_id=f"{saved_count} records",
        details={
            "saved_count": saved_count,
            "files": processed_names,
            "errors": errors,
        },
        status="success",
    )

    upload_data = UploadResultData(
        saved_count=saved_count,
        total_records=len(all_records),
        processed_files=processed_names,
        errors=errors,
        records=all_records,
        columns=COLUMNS,
    )

    return api_success(data=upload_data)
