from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from ..dependencies import get_current_user
from ..services import request_service

router = APIRouter(prefix="/api/v1/exports", tags=["exports"])


@router.get("")
@router.get("/")
async def export_csv(current_user: dict[str, Any] = Depends(get_current_user)):
    """Exports user request records to CSV with UTF-8 BOM encoding."""
    current_mmyyyy = datetime.now().strftime("%m%Y")
    filename = f"Automate_{current_mmyyyy}.csv"
    chunks = await request_service.iter_export_csv_chunks(current_user)

    return StreamingResponse(
        chunks,
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8-sig",
        },
    )
