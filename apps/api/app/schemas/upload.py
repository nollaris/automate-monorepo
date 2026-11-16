from typing import Any

from pydantic import BaseModel


class UploadResultData(BaseModel):
    saved_count: int
    total_records: int
    processed_files: list[str]
    errors: list[str]
    records: list[dict[str, Any]] | None = None
    columns: list[str] | None = None
