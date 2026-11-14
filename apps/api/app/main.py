import asyncio
import os
import sys
from contextlib import asynccontextmanager

if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    except Exception:
        pass

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import database as db
from app.routers import (
    auth_router,
    export_router,
    logs_router,
    requests_router,
    settings_router,
    sync_router,
    upload_router,
    users_router,
)
from app.schemas.common import (
    ApiResponse,
    HealthData,
    RootHealthResponse,
    api_error,
    api_success,
)


async def _auto_sync_loop(minutes: int, scope: str) -> None:
    """Opt-in periodic background sync (PAOLO_AUTO_SYNC_MINUTES > 0)."""
    from app.config import PAOLO_PASSWORD, PAOLO_USERNAME
    from app.services.sync_jobs import JobBusyError, job_manager

    if not (PAOLO_USERNAME and PAOLO_PASSWORD):
        return  # nothing to log in with
    await asyncio.sleep(60)  # let the server settle after startup
    while True:
        try:
            job_manager.start(scope=scope, source="auto")
        except JobBusyError:
            pass  # a manual run is in progress; try again next tick
        await asyncio.sleep(minutes * 60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure db tables exist
    db.init_db()

    from app.config import AUTO_MIGRATE_SQLITE, LEGACY_SQLITE_PATH
    from app.migrate import migrate_sqlite_to_postgres

    if (
        AUTO_MIGRATE_SQLITE
        and LEGACY_SQLITE_PATH
        and os.path.exists(LEGACY_SQLITE_PATH)
        and not os.path.exists(f"{LEGACY_SQLITE_PATH}.migrated")
    ):
        try:
            migrate_sqlite_to_postgres(
                sqlite_path=LEGACY_SQLITE_PATH,
                archive_marker=True,
                quiet=False,
            )
        except Exception as exc:
            print(f"[MIGRATE] Automatic SQLite migration warning: {exc}")

    from app.config import PAOLO_AUTO_SYNC_MINUTES, PAOLO_AUTO_SYNC_SCOPE

    task = None
    if PAOLO_AUTO_SYNC_MINUTES > 0:
        task = asyncio.create_task(
            _auto_sync_loop(PAOLO_AUTO_SYNC_MINUTES, PAOLO_AUTO_SYNC_SCOPE)
        )
    yield
    if task:
        task.cancel()


app = FastAPI(
    title="Automate System REST API",
    description="RESTful API for Automate User Request Form processing conforming to Postman API Standards",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# CORS configuration for development and local frontend services
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Standard Error Handlers (Envelope without duplicate 'detail' key)
@app.exception_handler(HTTPException)
async def custom_http_exception_handler(request: Request, exc: HTTPException):
    code_map = {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        409: "CONFLICT",
        422: "UNPROCESSABLE_ENTITY",
        500: "INTERNAL_SERVER_ERROR",
    }
    error_code = code_map.get(exc.status_code, f"HTTP_{exc.status_code}")
    error_payload = api_error(code=error_code, message=str(exc.detail))
    return JSONResponse(status_code=exc.status_code, content=error_payload)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    error_payload = api_error(
        code="VALIDATION_ERROR",
        message="Invalid input data format",
        details=exc.errors(),
    )
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, content=error_payload
    )


# System & API Health Check endpoints
@app.get("/health", response_model=RootHealthResponse, tags=["system"])
async def root_health():
    return {"status": "ok", "service": "api"}


@app.get("/api/health", response_model=ApiResponse[HealthData], tags=["system"])
@app.get("/api/v1/health", response_model=ApiResponse[HealthData], tags=["system"])
async def health_check():
    health_data = {
        "status": "ok",
        "app": "automate-fastapi",
        "version": "2.0.0",
        "api_standard": "Postman REST API Best Practices v1",
    }
    return api_success(data=health_data)


# Include Routers
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(requests_router)
app.include_router(sync_router)
app.include_router(upload_router)
app.include_router(export_router)
app.include_router(logs_router)
app.include_router(settings_router)
