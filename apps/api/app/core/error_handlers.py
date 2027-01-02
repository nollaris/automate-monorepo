"""FastAPI exception handlers producing the standard error envelope."""

import logging

import asyncpg
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from ..schemas.common import api_error
from .exceptions import AppError, DatabaseOperationError

logger = logging.getLogger(__name__)

_HTTP_CODE_MAP = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    422: "UNPROCESSABLE_ENTITY",
    429: "TOO_MANY_REQUESTS",
    500: "INTERNAL_SERVER_ERROR",
    502: "EXTERNAL_SERVICE_ERROR",
}


async def http_exception_handler(request: Request, exc: HTTPException):
    error_code = _HTTP_CODE_MAP.get(exc.status_code, f"HTTP_{exc.status_code}")
    payload = api_error(code=error_code, message=str(exc.detail))
    return JSONResponse(
        status_code=exc.status_code, content=payload, headers=exc.headers
    )


async def validation_exception_handler(request: Request, exc: RequestValidationError):
    payload = api_error(
        code="VALIDATION_ERROR",
        message="Invalid input data format",
        details=exc.errors(),
    )
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, content=payload
    )


async def app_error_handler(request: Request, exc: AppError):
    if exc.status_code >= 500:
        logger.error("%s: %s", type(exc).__name__, exc.message, exc_info=exc)
    payload = api_error(code=exc.error_code, message=exc.message, details=exc.details)
    return JSONResponse(status_code=exc.status_code, content=payload)


async def database_error_handler(
    request: Request, exc: SQLAlchemyError | asyncpg.PostgresError
):
    logger.exception("Database error on %s %s", request.method, request.url.path)
    return await app_error_handler(request, DatabaseOperationError())


async def unexpected_error_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    payload = api_error(code="INTERNAL_SERVER_ERROR", message="Internal server error")
    return JSONResponse(status_code=500, content=payload)


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(HTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(SQLAlchemyError, database_error_handler)
    app.add_exception_handler(asyncpg.PostgresError, database_error_handler)
    app.add_exception_handler(Exception, unexpected_error_handler)
