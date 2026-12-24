"""Dedicated PostgreSQL-backed background worker for portal synchronization."""

import argparse
import logging
import os
import queue
import signal
import socket
import threading
import time
from typing import Any

import psycopg

from . import config
from . import database as db
from .db.connection import close_db_pools, get_db_connection
from .db.security import decrypt_portal_password
from .queue import sync_queue
from .services.auto_sync_scheduler import auto_sync_scheduler
from .services.automate_sync_service import AutomateSyncService
from .services.log_cleanup_scheduler import log_cleanup_scheduler
from .services.urgent_match_service import run_post_sync_matching

logger = logging.getLogger(__name__)


def _record_sync_audit_best_effort(
    *,
    job_id: str,
    scope: str,
    status: str,
    triggered_by: str,
    records_count: int,
    message: str,
) -> None:
    if status not in ("completed", "error"):
        return
    action = "SYNC_COMPLETED" if status == "completed" else "SYNC_FAILED"
    audit_status = "success" if status == "completed" else "failure"
    try:
        db.record_audit_log(
            action=action,
            username=triggered_by or "system",
            target_type="sync_job",
            target_id=job_id,
            details={
                "scope": scope,
                "records_count": records_count,
                "message": message,
            },
            status=audit_status,
        )
    except Exception:
        logger.exception(
            "Failed to record audit log for sync job %s (status=%s)",
            job_id,
            status,
        )


def run_claimed_job(
    job: dict[str, Any],
    worker_id: str,
    *,
    stop_event: threading.Event | None = None,
    dsn: str | None = None,
) -> str:
    """Executes a claimed sync job in a worker thread while heartbeating on the caller thread."""
    job_id = str(job["id"])
    scope = str(job.get("scope") or "all")
    triggered_by = str(job.get("triggered_by") or "")
    portal_username = str(job.get("portal_username") or "")
    encrypted_pw = job.get("encrypted_password")
    password: str | None = decrypt_portal_password(encrypted_pw) if encrypted_pw else ""

    if job.get("cancel_requested"):
        sync_queue.finish(
            job_id,
            worker_id,
            status="cancelled",
            step="cancelled",
            message="Sync job cancelled by user.",
            dsn=dsn,
        )
        password = None
        return "cancelled"

    service = AutomateSyncService(
        username=portal_username,
        password=password or "",
        hospital_scope=scope,
    )
    password = None  # Drop plaintext reference as soon as service is constructed

    q: queue.Queue[dict[str, Any] | None] = queue.Queue(maxsize=512)
    scraper_thread = threading.Thread(
        target=service.run_sync_events,
        args=(q,),
        daemon=True,
        name=f"sync-exec-{job_id[:8]}",
    )
    scraper_thread.start()

    status = "running"
    step = "starting"
    progress = 0
    message = "Starting sync job..."
    result: dict[str, Any] | None = None
    error: str | None = None
    log_buffer: list[str] = []
    last_hb = time.monotonic()
    finished_written = False
    shutdown_requested = False

    def _flush_logs() -> None:
        if not log_buffer:
            return
        batch = list(log_buffer)
        log_buffer.clear()
        sync_queue.append_logs(
            job_id, batch, max_lines=config.SYNC_LOG_MAX_LINES, dsn=dsn
        )

    def _apply_event(event: dict[str, Any]) -> None:
        nonlocal status, step, progress, message, result, error
        ev_step = str(event.get("step") or "")
        ev_msg = str(event.get("message") or "")
        step = ev_step or step
        if ev_step not in ("error", "cancelled") and "progress" in event:
            progress = int(event.get("progress", progress))
        if ev_msg:
            message = ev_msg
            log_buffer.append(f"[{progress}%] {ev_msg}")
        if ev_step == "completed":
            status = "completed"
            result = event.get("data")
        elif ev_step == "cancelled":
            status = "cancelled"
        elif ev_step == "error":
            status = "error"
            error = str(event.get("error") or ev_msg or "Sync failed")

    try:
        while True:
            if (
                stop_event is not None
                and stop_event.is_set()
                and not shutdown_requested
            ):
                shutdown_requested = True
                service.cancel()

            drained_any = False
            while True:
                try:
                    item = q.get(timeout=0.5 if not drained_any else 0.0)
                except queue.Empty:
                    break
                drained_any = True
                if item is None:
                    scraper_thread.join(timeout=1.0)
                    break
                _apply_event(item)

            if not scraper_thread.is_alive() and q.empty():
                break

            now = time.monotonic()
            if (now - last_hb) >= config.SYNC_HEARTBEAT_SECONDS or len(
                log_buffer
            ) >= 20:
                _flush_logs()
                cancel_req = sync_queue.heartbeat(
                    job_id,
                    worker_id,
                    progress=progress,
                    step=step,
                    message=message,
                    dsn=dsn,
                )
                last_hb = now
                if cancel_req:
                    service.cancel()

        # Drain any trailing items after thread exit
        while not q.empty():
            item = q.get_nowait()
            if item is not None:
                _apply_event(item)

        if shutdown_requested and status == "running":
            status = "cancelled"
            step = "cancelled"
            message = "Sync job cancelled: worker shutting down."
            log_buffer.append(f"[{progress}%] {message}")
        elif status == "running":
            status = "error"
            step = "error"
            error = error or "Sync job stopped unexpectedly."
            message = error
            log_buffer.append(f"[{progress}%] {error}")

        _flush_logs()
        records_count = int(result.get("saved_count", 0)) if result else 0
        sync_queue.finish(
            job_id,
            worker_id,
            status=status,
            step=step,
            progress=progress,
            message=message,
            records_count=records_count,
            result=result,
            error=error,
            dsn=dsn,
        )
        finished_written = True
        _record_sync_audit_best_effort(
            job_id=job_id,
            scope=scope,
            status=status,
            triggered_by=triggered_by,
            records_count=records_count,
            message=error or message,
        )
        if status == "completed":
            try:
                run_post_sync_matching(
                    triggered_by=triggered_by or "system",
                    role="system",
                    dsn=dsn,
                )
            except Exception:
                logger.exception(
                    "Post-sync urgent request matching failed after job %s", job_id
                )
        return status
    finally:
        if not finished_written:
            try:
                _flush_logs()
                sync_queue.finish(
                    job_id,
                    worker_id,
                    status="cancelled" if shutdown_requested else "error",
                    step="cancelled" if shutdown_requested else "error",
                    progress=progress,
                    message=(
                        "worker shutting down"
                        if shutdown_requested
                        else (error or "Sync job aborted unexpectedly.")
                    ),
                    error=None
                    if shutdown_requested
                    else (error or "Sync job aborted."),
                    dsn=dsn,
                )
            except Exception:
                logger.exception(
                    "Failed to finalize sync job %s in finally block", job_id
                )


def _wait_for_notify_or_timeout(
    listen_conn: psycopg.Connection[Any] | None,
    timeout_seconds: float,
    stop_event: threading.Event,
) -> psycopg.Connection[Any] | None:
    """Waits on PostgreSQL LISTEN `sync_jobs` or falls back to a timed sleep."""
    if stop_event.is_set():
        return listen_conn

    if listen_conn is None or listen_conn.closed:
        try:
            listen_conn = psycopg.connect(config.DATABASE_URL, autocommit=True)
            listen_conn.execute("LISTEN sync_jobs")
            listen_conn.execute("LISTEN settings_updated")
        except Exception:
            logger.warning("Unable to open LISTEN connection; falling back to polling")
            stop_event.wait(timeout=timeout_seconds)
            return None

    try:
        gen = listen_conn.notifies(timeout=timeout_seconds, stop_after=1)
        for note in gen:
            if note.channel == "settings_updated":
                if note.payload == "auto_sync":
                    auto_sync_scheduler.wake_local()
                elif note.payload == "log_cleanup":
                    log_cleanup_scheduler.wake_local()
                else:
                    auto_sync_scheduler.wake_local()
                    log_cleanup_scheduler.wake_local()
            break
        return listen_conn
    except Exception:
        try:
            listen_conn.close()
        except Exception:
            pass
        stop_event.wait(timeout=min(1.0, timeout_seconds))
        return None


def _run_healthcheck() -> int:
    try:
        conn = get_db_connection()
        try:
            conn.execute("SELECT 1")
        finally:
            conn.close()
        return 0
    except Exception as exc:
        logger.error("Worker healthcheck failed: %s", exc)
        return 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Automate sync queue worker")
    parser.add_argument(
        "--healthcheck",
        action="store_true",
        help="Verify database connectivity and exit",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    if args.healthcheck:
        return _run_healthcheck()

    from .core.config import get_settings

    if get_settings().RUN_DB_MIGRATIONS:
        db.init_db()
    worker_id = f"{socket.gethostname()}:{os.getpid()}"
    stop_event = threading.Event()

    def _handle_signal(signum: int, _frame: Any) -> None:
        logger.info("Worker %s received signal %s; shutting down...", worker_id, signum)
        stop_event.set()

    signal.signal(signal.SIGINT, _handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_signal)

    recovered = sync_queue.recover_stale(config.SYNC_STALE_SECONDS)
    if recovered:
        logger.warning("Recovered %d stale running sync job(s) on startup", recovered)

    auto_sync_scheduler.start()
    log_cleanup_scheduler.start()

    listen_conn: psycopg.Connection[Any] | None = None
    last_recover = time.monotonic()

    logger.info("Sync worker %s started", worker_id)
    try:
        while not stop_event.is_set():
            now = time.monotonic()
            if (now - last_recover) >= 30.0:
                try:
                    rec = sync_queue.recover_stale(config.SYNC_STALE_SECONDS)
                    if rec:
                        logger.warning("Recovered %d stale sync job(s)", rec)
                except Exception:
                    logger.exception("Stale job recovery failed")
                last_recover = now

            try:
                job = sync_queue.claim_next(worker_id)
            except Exception:
                logger.exception("Failed to claim next sync job")
                stop_event.wait(timeout=config.SYNC_POLL_SECONDS)
                continue

            if job is None:
                listen_conn = _wait_for_notify_or_timeout(
                    listen_conn, config.SYNC_POLL_SECONDS, stop_event
                )
                continue

            logger.info(
                "Worker %s claimed sync job %s (scope=%s)",
                worker_id,
                job["id"],
                job["scope"],
            )
            run_claimed_job(job, worker_id, stop_event=stop_event)
    finally:
        log_cleanup_scheduler.stop()
        auto_sync_scheduler.stop()
        if listen_conn is not None and not listen_conn.closed:
            try:
                listen_conn.close()
            except Exception:
                pass
        close_db_pools()
        logger.info("Sync worker %s exited", worker_id)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
