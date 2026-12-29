"""Centralized application settings loaded once via pydantic-settings."""

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Path to app/, apps/api/, and root of the monorepo
APP_DIR = Path(__file__).resolve().parent.parent
API_DIR = APP_DIR.parent
MONOREPO_ROOT = API_DIR.parent.parent


def load_env(env_path: str | None = None) -> None:
    """Loads environment variables from .env file into os.environ."""
    candidates = [
        env_path,
        str(MONOREPO_ROOT / ".env"),
        str(API_DIR / ".env"),
    ]
    for target in candidates:
        if target and os.path.exists(target):
            try:
                with open(target, encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#") and "=" in line:
                            k, v = line.split("=", 1)
                            os.environ.setdefault(
                                k.strip(), v.strip().strip('"').strip("'")
                            )
            except Exception:
                pass


# Legacy module-level defaults kept for compatibility; prefer `get_settings()`
ADMIN_USERNAME = "admin"
PAOLO_BASE_URL = "https://automate.paolohospital.com"
PAOLO_AUTH_URL = "https://automate-auth.phyathai.com"
PAOLO_SKIP_EXISTING = True


class Settings(BaseSettings):
    """Application settings validated via pydantic-settings with fail-fast secrets."""

    model_config = SettingsConfigDict(
        env_file=(str(MONOREPO_ROOT / ".env"), str(API_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    SECRET_KEY: str = ""
    PORTAL_SECRET_KEY: str = ""
    CITIZEN_ID_KEY: str = ""
    URGENT_PASSWORD_KEY: str = ""
    RUN_DB_MIGRATIONS: bool = True

    URGENT_PDF_STORAGE_DIR: str = str(API_DIR / "data" / "urgent_pdfs")
    URGENT_PDF_MAX_BYTES: int = 10 * 1024 * 1024  # 10 MB per urgent PDF
    URGENT_PDF_TEMP_TTL_MINUTES: int = 30
    URGENT_PASSWORD_RETENTION_DAYS: int = 30
    URGENT_PASSWORD_COMPLETED_RETENTION_DAYS: int = 7

    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = ""

    COOKIE_SECURE: bool = False
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 5
    REFRESH_TOKEN_EXPIRE_DAYS: int = 1
    CORS_ORIGINS: str = ""
    NEXT_PUBLIC_URL: str = ""

    DATABASE_HOST: str = "localhost"
    DATABASE_PORT: str = "5432"
    DATABASE_USER: str = "automate"
    DATABASE_PASSWORD: str = ""
    DATABASE_NAME: str = "automate"
    DATABASE_URL: str | None = None
    DB_POOL_MIN_SIZE: int = 1
    DB_POOL_MAX_SIZE: int = 10
    DB_POOL_TIMEOUT: int = 30
    DB_POOL_RECYCLE: int = 1800
    DB_ECHO: bool = False

    PAOLO_BASE_URL: str = "https://automate.paolohospital.com"
    PHYATHAI_BASE_URL: str = "https://automate.phyathai.com"
    SYNC_AUTH_URL: str = "https://automate-auth.phyathai.com"
    PAOLO_AUTH_URL: str = "https://automate-auth.phyathai.com"
    PAOLO_SKIP_EXISTING: bool = True

    SYNC_MAX_QUEUED: int = 5
    SYNC_HEARTBEAT_SECONDS: int = 10
    SYNC_STALE_SECONDS: int = 90
    SYNC_POLL_SECONDS: float = 3.0
    SYNC_LOG_MAX_LINES: int = 300
    AUTO_SYNC_POLL_SECONDS: float = 30.0
    LOG_CLEANUP_POLL_SECONDS: float = 60.0
    ENABLE_INPROCESS_SCHEDULERS: bool = False

    DATA_TABLE_RATE_LIMIT: int = 60
    DATA_TABLE_RATE_WINDOW: float = 10.0
    AUTH_LOGIN_RATE_LIMIT: int = 10
    AUTH_LOGIN_RATE_WINDOW: float = 60.0
    AUTH_REFRESH_RATE_LIMIT: int = 30
    AUTH_REFRESH_RATE_WINDOW: float = 60.0
    UPLOAD_RATE_LIMIT: int = 20
    UPLOAD_RATE_WINDOW: float = 60.0
    URGENT_PASSWORD_RATE_LIMIT: int = 15
    URGENT_PASSWORD_RATE_WINDOW: float = 60.0

    @model_validator(mode="after")
    def validate_and_build_settings(self) -> "Settings":
        if not self.SECRET_KEY.strip():
            raise RuntimeError(
                "SECRET_KEY environment variable is required and must not be empty."
            )

        if not self.DATABASE_URL:
            if not self.DATABASE_PASSWORD.strip():
                raise RuntimeError(
                    "DATABASE_PASSWORD environment variable is required to build DATABASE_URL."
                )
            for field_name in (
                "DATABASE_HOST",
                "DATABASE_PORT",
                "DATABASE_USER",
                "DATABASE_NAME",
            ):
                if not str(getattr(self, field_name, "")).strip():
                    raise RuntimeError(
                        f"{field_name} environment variable must not be empty when DATABASE_URL is unset."
                    )
            encoded_user = quote_plus(self.DATABASE_USER)
            encoded_pass = quote_plus(self.DATABASE_PASSWORD)
            self.DATABASE_URL = (
                f"postgresql://{encoded_user}:{encoded_pass}"
                f"@{self.DATABASE_HOST}:{self.DATABASE_PORT}/{self.DATABASE_NAME}"
            )

        return self

    @property
    def async_database_url(self) -> str:
        """Returns DATABASE_URL normalized to the postgresql+asyncpg:// driver scheme."""
        raw = (self.DATABASE_URL or "").strip()
        if raw.startswith("postgresql+asyncpg://"):
            return raw
        if raw.startswith("postgres://"):
            return "postgresql+asyncpg://" + raw[len("postgres://") :]
        if raw.startswith("postgresql://"):
            return "postgresql+asyncpg://" + raw[len("postgresql://") :]
        return raw


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Returns the cached process-wide Settings instance."""
    load_env()
    return Settings()


def load_settings() -> Settings:
    """Compatibility alias returning the cached Settings instance."""
    return get_settings()
