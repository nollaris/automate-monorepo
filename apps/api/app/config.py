import os
from pathlib import Path
from urllib.parse import quote_plus

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Path to apps/api and root of the monorepo
APP_DIR = Path(__file__).resolve().parent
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


class Settings(BaseSettings):
    """Application settings validated via pydantic-settings with fail-fast secrets."""

    model_config = SettingsConfigDict(
        env_file=(str(MONOREPO_ROOT / ".env"), str(API_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 5
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = ""

    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_USER: str = "automate"
    POSTGRES_PASSWORD: str = ""
    POSTGRES_DB: str = "automate"
    DATABASE_URL: str | None = None

    AUTOMATE_DB_PATH: str = str(MONOREPO_ROOT / "data" / "automate.db")
    AUTO_MIGRATE_SQLITE: bool = True

    PAOLO_BASE_URL: str = "https://automate.paolohospital.com"
    PAOLO_AUTH_URL: str = "https://automate-auth.phyathai.com"
    PAOLO_USERNAME: str = ""
    PAOLO_PASSWORD: str = ""

    # Polite-crawling limits (avoid tripping Cloudflare rate limiting / bot checks)
    PAOLO_MIN_DELAY: float = 2.0
    PAOLO_MAX_DELAY: float = 5.0
    PAOLO_BATCH_SIZE: int = 10
    PAOLO_BATCH_COOLDOWN: float = 20.0
    PAOLO_MAX_ITEMS: int = 50
    PAOLO_SKIP_EXISTING: bool = True

    # Opt-in periodic background sync (minutes, 0 = disabled; needs PAOLO_USERNAME/PASSWORD)
    PAOLO_AUTO_SYNC_MINUTES: int = 0
    PAOLO_AUTO_SYNC_SCOPE: str = "all"

    @model_validator(mode="after")
    def validate_and_build_settings(self) -> "Settings":
        if not self.SECRET_KEY.strip():
            raise RuntimeError(
                "SECRET_KEY environment variable is required and must not be empty."
            )

        if "ACCESS_TOKEN_EXPIRE_MINUTES" not in self.model_fields_set:
            legacy_timeout = os.environ.get("SESSION_TIMEOUT_MINUTES")
            if legacy_timeout:
                self.ACCESS_TOKEN_EXPIRE_MINUTES = int(legacy_timeout)

        if not self.DATABASE_URL:
            if not self.POSTGRES_PASSWORD.strip():
                raise RuntimeError(
                    "POSTGRES_PASSWORD environment variable is required to build DATABASE_URL."
                )
            encoded_user = quote_plus(self.POSTGRES_USER)
            encoded_pass = quote_plus(self.POSTGRES_PASSWORD)
            self.DATABASE_URL = (
                f"postgresql://{encoded_user}:{encoded_pass}"
                f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
            )

        return self


def load_settings() -> Settings:
    """Loads .env and validates runtime Settings."""
    load_env()
    return Settings()


settings = load_settings()

SECRET_KEY = settings.SECRET_KEY
JWT_ALGORITHM = settings.JWT_ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES
REFRESH_TOKEN_EXPIRE_DAYS = settings.REFRESH_TOKEN_EXPIRE_DAYS

ADMIN_USERNAME = settings.ADMIN_USERNAME
ADMIN_PASSWORD = settings.ADMIN_PASSWORD

POSTGRES_HOST = settings.POSTGRES_HOST
POSTGRES_PORT = settings.POSTGRES_PORT
POSTGRES_USER = settings.POSTGRES_USER
POSTGRES_PASSWORD = settings.POSTGRES_PASSWORD
POSTGRES_DB = settings.POSTGRES_DB
DATABASE_URL: str = settings.DATABASE_URL or ""

LEGACY_SQLITE_PATH = settings.AUTOMATE_DB_PATH
AUTO_MIGRATE_SQLITE = settings.AUTO_MIGRATE_SQLITE
DB_PATH = DATABASE_URL

PAOLO_BASE_URL = settings.PAOLO_BASE_URL
PAOLO_AUTH_URL = settings.PAOLO_AUTH_URL
PAOLO_USERNAME = settings.PAOLO_USERNAME
PAOLO_PASSWORD = settings.PAOLO_PASSWORD

PAOLO_MIN_DELAY = settings.PAOLO_MIN_DELAY
PAOLO_MAX_DELAY = settings.PAOLO_MAX_DELAY
PAOLO_BATCH_SIZE = settings.PAOLO_BATCH_SIZE
PAOLO_BATCH_COOLDOWN = settings.PAOLO_BATCH_COOLDOWN
PAOLO_MAX_ITEMS = settings.PAOLO_MAX_ITEMS
PAOLO_SKIP_EXISTING = settings.PAOLO_SKIP_EXISTING
PAOLO_AUTO_SYNC_MINUTES = settings.PAOLO_AUTO_SYNC_MINUTES
PAOLO_AUTO_SYNC_SCOPE = settings.PAOLO_AUTO_SYNC_SCOPE
