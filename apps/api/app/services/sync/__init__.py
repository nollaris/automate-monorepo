"""Modular Automate portal sync package."""

from .html_parser import parse_audit_trails_from_html, parse_printable_html
from .models import HOSPITAL_SCOPES, SYNC_TARGETS, SyncBlockedError
from .runner import AutomateSyncService
from .session import AutomateSession

__all__ = [
    "AutomateSession",
    "AutomateSyncService",
    "HOSPITAL_SCOPES",
    "SYNC_TARGETS",
    "SyncBlockedError",
    "parse_audit_trails_from_html",
    "parse_printable_html",
]
