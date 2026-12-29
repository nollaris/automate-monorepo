"""Constants, hospital scopes, and error types for Automate portal sync."""

import re

from ...config import PAOLO_BASE_URL, PHYATHAI_BASE_URL

REF_NO_RE = re.compile(r"[A-Za-z]{3,8}-\d{2}-\d{4,8}")
BLOCK_MARKERS = (
    "just a moment",
    "attention required",
    "cf-challenge",
    "cf-browser-verification",
    "error 1015",  # Cloudflare rate-limited
    "access denied",
)
MAX_CONSECUTIVE_BLOCKS = 3


class SyncBlockedError(RuntimeError):
    """Raised when Cloudflare keeps challenging/rate-limiting us."""


PORTAL_TASK_PATH = "/th/Task/MyTask"


def build_sync_targets(
    paolo_base_url: str = PAOLO_BASE_URL,
    phyathai_base_url: str = PHYATHAI_BASE_URL,
) -> list[tuple[str, str]]:
    """Builds portal /th/Task/MyTask target list from configured base URLs."""
    entries = [
        ("Paolo", paolo_base_url.strip(), "PAOLO_BASE_URL"),
        ("Phyathai", phyathai_base_url.strip(), "PHYATHAI_BASE_URL"),
    ]
    missing = [env_name for _, url, env_name in entries if not url]
    if missing:
        raise RuntimeError(
            f"Missing required portal URL environment variable(s): {', '.join(missing)}"
        )
    return [(name, f"{url.rstrip('/')}{PORTAL_TASK_PATH}") for name, url, _ in entries]


# All portal /th/Task/MyTask endpoints synced together on every run
# Kept empty at import time when env vars are unset so non-sync imports do not fail.
SYNC_TARGETS: list[tuple[str, str]] = [
    (name, f"{url.rstrip('/')}{PORTAL_TASK_PATH}")
    for name, url in (
        ("Paolo", PAOLO_BASE_URL.strip()),
        ("Phyathai", PHYATHAI_BASE_URL.strip()),
    )
    if url
]

# Retained for import compatibility; sync always runs all targets
HOSPITAL_SCOPES = {
    "all": {
        "name": "All Hospitals (Paolo + Phyathai)",
        "targets": SYNC_TARGETS,
    },
}

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
