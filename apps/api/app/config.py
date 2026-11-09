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

# Polite-crawling limits (avoid tripping Cloudflare rate limiting / bot checks)
PAOLO_MIN_DELAY = float(os.environ.get("PAOLO_MIN_DELAY", "2.0"))  # sec between rows
PAOLO_MAX_DELAY = float(os.environ.get("PAOLO_MAX_DELAY", "5.0"))
PAOLO_BATCH_SIZE = int(os.environ.get("PAOLO_BATCH_SIZE", "10"))  # rows per burst
PAOLO_BATCH_COOLDOWN = float(os.environ.get("PAOLO_BATCH_COOLDOWN", "20.0"))  # sec
PAOLO_MAX_ITEMS = int(os.environ.get("PAOLO_MAX_ITEMS", "50"))  # per run, 0 = no cap
PAOLO_SKIP_EXISTING = os.environ.get("PAOLO_SKIP_EXISTING", "true").lower() == "true"
# Opt-in periodic background sync (minutes, 0 = disabled; needs PAOLO_USERNAME/PASSWORD)
PAOLO_AUTO_SYNC_MINUTES = int(os.environ.get("PAOLO_AUTO_SYNC_MINUTES", "0"))
PAOLO_AUTO_SYNC_SCOPE = os.environ.get("PAOLO_AUTO_SYNC_SCOPE", "all")

os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
