from typing import Any

from pydantic import BaseModel


class ApiMeta(BaseModel):
    page: int | None = None
    limit: int | None = None
    total: int | None = None
    total_pages: int | None = None
    columns: list[str] | None = None


class ApiResponse[T](BaseModel):
    success: bool = True
    data: T | None = None
    meta: ApiMeta | None = None


class ApiErrorDetail(BaseModel):
    code: str
    message: str
    details: Any | None = None


class ApiErrorResponse(BaseModel):
    success: bool = False
    error: ApiErrorDetail


class MessageData(BaseModel):
    message: str


class RootHealthResponse(BaseModel):
    status: str
    service: str


class HealthData(BaseModel):
    status: str
    app: str
    version: str
    api_standard: str | None = None
    queue: dict[str, Any] | None = None


def api_success(
    data: Any = None, meta: ApiMeta | dict[str, Any] | None = None
) -> dict[str, Any]:
    response: dict[str, Any] = {"success": True, "data": data}
    if meta is not None:
        response["meta"] = meta
    return response


def api_error(code: str, message: str, details: Any = None) -> dict[str, Any]:
    return {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "details": details,
        },
    }
