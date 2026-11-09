import os
from pathlib import Path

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


# Ensure .env is loaded
load_env()

SECRET_KEY = os.environ.get("SECRET_KEY", "automate-secure-session-key-2026")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES")
    or os.environ.get("SESSION_TIMEOUT_MINUTES")
    or "5"
)
REFRESH_TOKEN_EXPIRE_DAYS = int(os.environ.get("REFRESH_TOKEN_EXPIRE_DAYS", "7"))
DB_PATH = os.environ.get("AUTOMATE_DB_PATH") or str(
    MONOREPO_ROOT / "data" / "automate.db"
)

# Paolo Automate Portal Configuration
PAOLO_BASE_URL = os.environ.get("PAOLO_BASE_URL", "https://automate.paolohospital.com")
PAOLO_AUTH_URL = os.environ.get("PAOLO_AUTH_URL", "https://automate-auth.phyathai.com")
PAOLO_USERNAME = os.environ.get("PAOLO_USERNAME", "")
PAOLO_PASSWORD = os.environ.get("PAOLO_PASSWORD", "")

os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
