from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from ..core.exceptions import ValidationError
from ..core.rate_limit import upload_rate_limit
from ..dependencies import require_role
from ..schemas.common import ApiResponse, api_success
from ..schemas.upload import UploadResultData
from ..services import upload_service

router = APIRouter(prefix="/api/v1/uploads", tags=["uploads"])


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
async def upload_pdf(
    pdf_files: list[UploadFile] = File(...),
    user: dict[str, Any] = Depends(require_role("admin", "operator")),
):
    try:
        upload_data = await upload_service.process_pdf_uploads(
            [(f.file, f.filename) for f in pdf_files],
            actor=user,
        )
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.message,
        )
    return api_success(data=upload_data)
