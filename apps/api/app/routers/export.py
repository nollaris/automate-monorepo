from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from .. import database as db
from ..dependencies import get_current_user
from ..services import request_service

router = APIRouter(prefix="/api/v1/exports", tags=["exports"])


@router.get("")
@router.get("/")
def export_csv(current_user: dict[str, Any] = Depends(get_current_user)):
    """
    Exports user request records to CSV with UTF-8 BOM encoding.
    """
    current_mmyyyy = datetime.now().strftime("%m%Y")
    operator_user_id = request_service.resolve_operator_user_id(current_user)
    records = db.get_all_records(operator_user_id=operator_user_id)
    filename = f"Automate_{current_mmyyyy}.csv"

    return StreamingResponse(
        db.iter_records_csv_chunks(records),
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8-sig",
        },
    )
