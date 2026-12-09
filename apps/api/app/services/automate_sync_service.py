"""Compatibility facade re-exporting `app.services.sync`."""

from .sync import (  # noqa: F401
    HOSPITAL_SCOPES,
    AutomateSession,
    AutomateSyncService,
    SyncBlockedError,
    parse_audit_trails_from_html,
    parse_printable_html,
)
