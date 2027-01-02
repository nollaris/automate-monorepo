"""Reusable base class for asyncio-native periodic background schedulers."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from datetime import UTC, datetime

from ..db.engine import notify_settings_updated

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
    """Manages asyncio task lifecycle, local wake, and Postgres NOTIFY for a scheduler."""

    thread_name: str
    notify_payload: str

    def __init__(self) -> None:
        self._stop_event: asyncio.Event | None = None
        self._wake_event: asyncio.Event | None = None
        self._task: asyncio.Task[None] | None = None

    def _get_poll_seconds(self) -> float:
        raise NotImplementedError

    async def tick(self) -> bool:
        raise NotImplementedError

    async def start(self) -> None:
        if self._task is not None and not self._task.done():
            return
        self._stop_event = asyncio.Event()
        self._wake_event = asyncio.Event()
        self._task = asyncio.create_task(self._run_loop(), name=self.thread_name)

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._wake_event is not None:
            self._wake_event.set()
        task = self._task
        self._task = None
        if task is not None and not task.done():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task

    def wake_local(self) -> None:
        """Wakes the local scheduler task without emitting a DB notification."""
        if self._wake_event is not None:
            self._wake_event.set()

    async def notify(self) -> None:
        """Wakes local and worker-process schedulers after settings are updated."""
        self.wake_local()
        try:
            await notify_settings_updated(self.notify_payload)
        except Exception:
            logger.debug("Best-effort NOTIFY settings_updated failed", exc_info=True)

    async def _run_loop(self) -> None:
        poll_seconds = self._get_poll_seconds()
        assert self._stop_event is not None and self._wake_event is not None
        while not self._stop_event.is_set():
            try:
                await self.tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("%s tick failed", self.__class__.__name__)
            try:
                await asyncio.wait_for(self._wake_event.wait(), timeout=poll_seconds)
            except TimeoutError:
                pass
            self._wake_event.clear()
