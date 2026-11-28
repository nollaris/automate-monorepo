"""Compatibility facade for `app.core.config`."""

from .core.config import (  # noqa: F401
    ADMIN_USERNAME,
    API_DIR,
    APP_DIR,
    MONOREPO_ROOT,
    PAOLO_AUTH_URL,
    PAOLO_BASE_URL,
    PAOLO_SKIP_EXISTING,
    Settings,
    get_settings,
    load_env,
    load_settings,
)

settings = get_settings()

SECRET_KEY = settings.SECRET_KEY

ADMIN_PASSWORD = settings.ADMIN_PASSWORD

COOKIE_SECURE = settings.COOKIE_SECURE
JWT_ALGORITHM = settings.JWT_ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES
REFRESH_TOKEN_EXPIRE_DAYS = settings.REFRESH_TOKEN_EXPIRE_DAYS
CORS_ORIGINS = settings.CORS_ORIGINS

DATABASE_HOST = settings.DATABASE_HOST
DATABASE_PORT = settings.DATABASE_PORT
DATABASE_USER = settings.DATABASE_USER
DATABASE_PASSWORD = settings.DATABASE_PASSWORD
DATABASE_NAME = settings.DATABASE_NAME
DATABASE_URL: str = settings.DATABASE_URL or ""
