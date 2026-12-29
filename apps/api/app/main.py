"""FastAPI application composition root."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import database as db
from app.core.config import Settings, get_settings
from app.core.error_handlers import register_exception_handlers
from app.core.urgent_crypto import UrgentCryptoConfigError, validate_urgent_key
from app.db.engine import dispose_engines
from app.routers import (
    auth_router,
    export_router,
    hospitals_router,
    logs_router,
    requests_router,
    settings_router,
    sync_patterns_router,
    sync_router,
    upload_router,
    urgent_router,
    users_router,
)
from app.schemas.common import (
    ApiResponse,
    HealthData,
    RootHealthResponse,
    api_success,
)
from app.services.auto_sync_scheduler import auto_sync_scheduler
from app.services.log_cleanup_scheduler import log_cleanup_scheduler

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
    settings: Settings = app.state.settings
    if settings.RUN_DB_MIGRATIONS:
        await db.init_db()
    try:
        validate_urgent_key(settings.URGENT_PASSWORD_KEY)
    except UrgentCryptoConfigError as exc:
        logging.getLogger(__name__).warning(
            "Urgent password encryption disabled: %s", exc.message
        )
    if settings.ENABLE_INPROCESS_SCHEDULERS:
        try:
            from app.queue import sync_queue

            if (await sync_queue.metrics()).get("worker_alive"):
                logging.getLogger(__name__).warning(
                    "ENABLE_INPROCESS_SCHEDULERS=true while a dedicated worker is alive; "
                    "schedulers may run in both processes."
                )
        except Exception:
            pass
        await auto_sync_scheduler.start()
        await log_cleanup_scheduler.start()
    yield
    if settings.ENABLE_INPROCESS_SCHEDULERS:
        await log_cleanup_scheduler.stop()
        await auto_sync_scheduler.stop()
    await dispose_engines()


def _resolve_cors_origins(settings: Settings) -> list[str]:
    configured = [
        o.strip().rstrip("/")
        for o in settings.CORS_ORIGINS.split(",")
        if o and o.strip()
    ]
    if settings.NEXT_PUBLIC_URL.strip():
        configured.append(settings.NEXT_PUBLIC_URL.strip().rstrip("/"))
    if configured:
        return list(dict.fromkeys(configured))
    return list(_DEFAULT_CORS_ORIGINS)


def _register_middleware(app: FastAPI, settings: Settings) -> None:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(settings),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )


def _register_health_routes(app: FastAPI) -> None:
    @app.get("/health", response_model=RootHealthResponse, tags=["system"])
    async def root_health():
        return {"status": "ok", "service": "api"}

    @app.get("/api/health", response_model=ApiResponse[HealthData], tags=["system"])
    @app.get("/api/v1/health", response_model=ApiResponse[HealthData], tags=["system"])
    async def health_check():
        from app.queue import sync_queue

        queue_info: dict[str, object] | None = None
        try:
            m = await sync_queue.metrics()
            queue_info = {
                "waiting": m["waiting"],
                "active": m["active"],
                "worker_alive": m["worker_alive"],
            }
        except Exception:
            queue_info = None

        health_data = {
            "status": "ok",
            "app": "automate-fastapi",
            "version": "2.0.0",
            "api_standard": "Postman REST API Best Practices v1",
            "queue": queue_info,
        }
        return api_success(data=health_data)


def _register_routers(app: FastAPI) -> None:
    for router in (
        auth_router,
        users_router,
        hospitals_router,
        requests_router,
        sync_router,
        sync_patterns_router,
        upload_router,
        urgent_router,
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
