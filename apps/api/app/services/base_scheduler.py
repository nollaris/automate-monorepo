"""Reusable base class for periodic background schedulers."""

from __future__ import annotations

import logging
import threading
from datetime import UTC, datetime

from ..db.connection import notify_settings_updated

logger = logging.getLogger(__name__)


def elapsed_seconds_since(raw_value: object) -> float | None:
    """Returns seconds elapsed since an ISO string or datetime, or None if invalid/missing."""
    if not raw_value:
        return None
    try:
        ts = (
            raw_value
            if isinstance(raw_value, datetime)
            else datetime.fromisoformat(str(raw_value))
        )
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        return (datetime.now(UTC) - ts).total_seconds()
    except ValueError:
        return None


class BasePeriodicScheduler:
    """Manages daemon thread lifecycle, local wake, and Postgres NOTIFY for a scheduler."""

    thread_name: str
    notify_payload: str

    def __init__(self) -> None:
        self._stop_event = threading.Event()
        self._wake_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()

    def _get_poll_seconds(self) -> float:
        raise NotImplementedError

    def tick(self) -> bool:
        raise NotImplementedError

    def start(self) -> None:
        with self._lock:
            if self._thread is not None and self._thread.is_alive():
                return
            self._stop_event.clear()
            self._wake_event.clear()
            self._thread = threading.Thread(
                target=self._run_loop,
                daemon=True,
                name=self.thread_name,
            )
            self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        self._wake_event.set()
        with self._lock:
            thread = self._thread
            self._thread = None
        if thread is not None and thread.is_alive():
            thread.join(timeout=3.0)

    def wake_local(self) -> None:
        """Wakes the local scheduler thread without emitting a DB notification."""
        self._wake_event.set()

    def notify(self) -> None:
        """Wakes local and worker-process schedulers after settings are updated."""
        self._wake_event.set()
        try:
            notify_settings_updated(self.notify_payload)
        except Exception:
            logger.debug("Best-effort NOTIFY settings_updated failed", exc_info=True)

    def _run_loop(self) -> None:
        poll_seconds = self._get_poll_seconds()
        while not self._stop_event.is_set():
            try:
                self.tick()
            except Exception:
                logger.exception("%s tick failed", self.__class__.__name__)
            self._wake_event.wait(timeout=poll_seconds)
            self._wake_event.clear()
