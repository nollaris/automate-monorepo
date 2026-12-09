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


# Hospital scope configurations mapping to their respective /th/Task/MyTask endpoints
HOSPITAL_SCOPES = {
    "all": {
        "name": "All Hospitals (Paolo + Phyathai)",
        "targets": [
            ("Paolo", "https://automate.paolohospital.com/th/Task/MyTask"),
            ("Phyathai", "https://automate.phyathai.com/th/Task/MyTask"),
        ],
    },
    "paolo": {
        "name": "Paolo Hospital Group",
        "targets": [
            ("Paolo", "https://automate.paolohospital.com/th/Task/MyTask"),
        ],
    },
    "phyathai": {
        "name": "Phyathai Hospital Group",
        "targets": [
            ("Phyathai", "https://automate.phyathai.com/th/Task/MyTask"),
        ],
    },
}

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
