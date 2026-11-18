import os
import shutil
import tempfile
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from .. import database as db
from ..dependencies import require_role
from ..form_parser import COLUMNS, is_allowed_ref_no, parse_form_pdf
from ..schemas.common import ApiResponse, api_success
from ..schemas.upload import UploadResultData

router = APIRouter(prefix="/api/v1/uploads", tags=["uploads"])


@router.post("", response_model=ApiResponse[UploadResultData])
@router.post("/", response_model=ApiResponse[UploadResultData])
async def upload_pdf(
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
        for f in pdf_files:
            filename = f.filename or "uploaded.pdf"
            if not filename.lower().endswith(".pdf"):
                errors.append(f"{filename}: Not a valid PDF file (.pdf required)")
                continue

            saved_path = os.path.join(tmpdir, filename)
            with open(saved_path, "wb") as buffer:
                shutil.copyfileobj(f.file, buffer)

            try:
                record = parse_form_pdf(saved_path)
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

    try:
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
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error saving to PostgreSQL database: {str(e)}",
        )
