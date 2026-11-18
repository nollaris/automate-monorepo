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
    REFRESH_TOKEN_EXPIRE_DAYS: int = 1
    COOKIE_SECURE: bool = False

    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = ""

    DATABASE_HOST: str = "localhost"
    DATABASE_PORT: str = "5432"
    DATABASE_USER: str = "automate"
    DATABASE_PASSWORD: str = ""
    DATABASE_NAME: str = "automate"
    DATABASE_URL: str | None = None

    PAOLO_BASE_URL: str = "https://automate.paolohospital.com"
    PAOLO_AUTH_URL: str = "https://automate-auth.phyathai.com"
    PAOLO_USERNAME: str = ""
    PAOLO_PASSWORD: str = ""
    PAOLO_SKIP_EXISTING: bool = True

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
            encoded_user = quote_plus(self.DATABASE_USER)
            encoded_pass = quote_plus(self.DATABASE_PASSWORD)
            self.DATABASE_URL = (
                f"postgresql://{encoded_user}:{encoded_pass}"
                f"@{self.DATABASE_HOST}:{self.DATABASE_PORT}/{self.DATABASE_NAME}"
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
COOKIE_SECURE = settings.COOKIE_SECURE

ADMIN_USERNAME = settings.ADMIN_USERNAME
ADMIN_PASSWORD = settings.ADMIN_PASSWORD

DATABASE_HOST = settings.DATABASE_HOST
DATABASE_PORT = settings.DATABASE_PORT
DATABASE_USER = settings.DATABASE_USER
DATABASE_PASSWORD = settings.DATABASE_PASSWORD
DATABASE_NAME = settings.DATABASE_NAME
DATABASE_URL: str = settings.DATABASE_URL or ""

PAOLO_BASE_URL = settings.PAOLO_BASE_URL
PAOLO_AUTH_URL = settings.PAOLO_AUTH_URL
PAOLO_USERNAME = settings.PAOLO_USERNAME
PAOLO_PASSWORD = settings.PAOLO_PASSWORD
PAOLO_SKIP_EXISTING = settings.PAOLO_SKIP_EXISTING
