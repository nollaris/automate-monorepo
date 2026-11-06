from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Response

from .. import database as db
from ..dependencies import get_current_user

router = APIRouter(prefix="/api/v1/exports", tags=["exports"])


@router.get("")
@router.get("/")
def export_csv(current_user: dict[str, Any] = Depends(get_current_user)):
    """
    Exports user request records to CSV with UTF-8 BOM encoding.
    """
    current_mmyyyy = datetime.now().strftime("%m%Y")
    records = db.get_all_records()
    filename = f"Automate_{current_mmyyyy}.csv"

    csv_content = db.export_records_to_csv_string(records)
    csv_bytes = csv_content.encode("utf-8-sig")

    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8-sig",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8-sig",
        },
    )
