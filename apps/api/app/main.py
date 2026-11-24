"""FastAPI application composition root."""

import asyncio
import os
import sys
from contextlib import asynccontextmanager

if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    except Exception:
        pass

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import database as db
from app.core.config import Settings, get_settings
from app.core.error_handlers import register_exception_handlers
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
    api_success,
)

_DEFAULT_CORS_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure db tables exist
    db.init_db()
    yield


def _register_middleware(app: FastAPI, active_settings: Settings) -> None:
    cors_origins = list(_DEFAULT_CORS_ORIGINS)
    public_web_url = (
        (active_settings.NEXT_PUBLIC_URL or os.environ.get("NEXT_PUBLIC_URL") or "")
        .strip()
        .rstrip("/")
    )
    if public_web_url and public_web_url not in cors_origins:
        cors_origins.append(public_web_url)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


def _register_health_routes(app: FastAPI) -> None:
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


def _register_routers(app: FastAPI) -> None:
    for router in (
        auth_router,
        users_router,
        requests_router,
        sync_router,
        upload_router,
        export_router,
        logs_router,
        settings_router,
    ):
        app.include_router(router)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Builds and configures a FastAPI application instance."""
    active_settings = settings or get_settings()
    application = FastAPI(
        title="Automate System REST API",
        description="RESTful API for Automate User Request Form processing conforming to Postman API Standards",
        version="2.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )
    application.state.settings = active_settings
    _register_middleware(application, active_settings)
    register_exception_handlers(application)
    _register_health_routes(application)
    _register_routers(application)
    return application


app = create_app()
