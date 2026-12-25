"""Constants, hospital scopes, and error types for Automate portal sync."""

import re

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


# All portal /th/Task/MyTask endpoints synced together on every run
SYNC_TARGETS: list[tuple[str, str]] = [
    ("Paolo", "https://automate.paolohospital.com/th/Task/MyTask"),
    ("Phyathai", "https://automate.phyathai.com/th/Task/MyTask"),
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
