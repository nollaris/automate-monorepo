"""Post-sync urgent request matching service (worker-safe: no FastAPI imports)."""

from __future__ import annotations

import logging

from ..db import audit as audit_db
from ..db import urgent as urgent_db

logger = logging.getLogger(__name__)


async def run_post_sync_matching(
    *,
    triggered_by: str = "system",
    user_id: int | None = None,
    role: str = "system",
    dsn: str | None = None,
) -> dict[str, int]:
    """Runs idempotent matching between urgent_requests and user_requests."""
    stats = await urgent_db.run_urgent_match_pass(dsn=dsn)
    if stats["auto_matched"] > 0 or stats["new_suggestions"] > 0:
        try:
            await audit_db.record_audit_log(
                action="URGENT_MATCH_RUN",
                user_id=user_id,
                username=triggered_by,
                role=role,
                target_type="urgent_request",
                target_id="post_sync",
                details=stats,
                status="success",
                dsn=dsn,
            )
        except Exception:
            logger.exception("Failed to record audit log for urgent post-sync matching")
    return stats


async def purge_expired_passwords_job(*, dsn: str | None = None) -> int:
    """Purges expired urgent request passwords and records an audit entry when any are purged."""
    purged = await urgent_db.purge_expired_urgent_passwords(dsn=dsn)
    if purged > 0:
        try:
            await audit_db.record_audit_log(
                action="URGENT_PASSWORD_AUTO_PURGED",
                username="auto-cleanup",
                role="system",
                target_type="urgent_request",
                target_id="password_retention",
                details={"purged_count": purged},
                status="success",
                dsn=dsn,
            )
        except Exception:
            logger.exception(
                "Failed to record audit log for expired urgent password purge"
            )
    return purged
