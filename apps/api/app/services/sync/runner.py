"""AutomateSyncService orchestrator for portal synchronization."""

import asyncio
import json
import logging
import queue
import re
import threading
from collections.abc import AsyncGenerator
from time import sleep
from typing import Any
from urllib.parse import urljoin

import httpx

from ...database import (
    get_existing_request_statuses_by_ref_nos,
    get_open_requests,
    mark_requests_auto_closed,
    save_or_update_batch,
    save_request_audit_trails,
)
from .html_parser import (
    _discover_datatables_ajax,
    _extract_card_rows,
    _extract_rows_from_datatables_json,
    _extract_table_rows,
    parse_audit_trails_from_html,
    parse_printable_html,
)
from .models import (
    MAX_CONSECUTIVE_BLOCKS,
    SYNC_TARGETS,
    SyncBlockedError,
)
from .patterns import (
    SyncPatternConfigError,
    SyncPatternSet,
    load_active_sync_patterns,
)
from .session import AutomateSession

logger = logging.getLogger("automate_sync_service")


class AutomateSyncService:
    """
    Orchestrates syncing requests from /th/Task/MyTask into PostgreSQL
    using direct HTTP requests (`httpx`) and HTML parsing (`BeautifulSoup`).
    """

    def __init__(
        self,
        username: str | None = None,
        password: str | None = None,
        hospital_scope: str = "all",
        loop: asyncio.AbstractEventLoop | None = None,
        patterns: SyncPatternSet | None = None,
    ):
        self.username = username
        self.password = password
        self.hospital_scope = "all"
        self.session = AutomateSession(username=self.username, password=self.password)
        self._cancel_event = threading.Event()
        self._loop = loop
        self._patterns = patterns
        self._active_patterns: SyncPatternSet | None = patterns

    def _run_db(self, coro: Any) -> Any:
        """Executes an async DB coroutine on the owning event loop (or a fresh loop)."""
        if self._loop is not None and self._loop.is_running():
            return asyncio.run_coroutine_threadsafe(coro, self._loop).result()
        return asyncio.run(coro)

    def cancel(self) -> None:
        """Signals the sync worker to stop immediately and closes the session."""
        self._cancel_event.set()
        try:
            self.session.close()
        except Exception:
            pass

    def is_cancelled(self) -> bool:
        return self._cancel_event.is_set()

    def _is_blocked(
        self,
        response: httpx.Response,
        patterns: SyncPatternSet | None = None,
    ) -> bool:
        """True when Cloudflare is showing a challenge / rate-limit page."""
        if response.status_code == 429:
            return True
        try:
            haystack = (response.text or "")[:4000].lower()
        except Exception:
            return False
        active = patterns or self._active_patterns
        if active is None:
            raise SyncPatternConfigError(
                "Active sync patterns must be loaded before checking blocked responses"
            )
        if active.is_blocked_text(haystack):
            return True
        return response.status_code in (403, 503) and "cloudflare" in haystack

    def _sleep_with_heartbeat(
        self, q: queue.Queue, seconds: float, progress: int, why: str
    ):
        """Sleep in 1s slices, emitting a heartbeat or exiting early if cancelled."""
        remaining = seconds
        while remaining > 0 and not self._cancel_event.is_set():
            chunk = min(1.0, remaining)
            sleep(chunk)
            remaining -= chunk
            if remaining > 0 and int(remaining) % 5 == 0:
                q.put(
                    {
                        "step": "waiting",
                        "progress": progress,
                        "message": f"{why} (~{int(remaining)}s remaining)",
                    }
                )

    def _handle_block(self, q: queue.Queue, blocks: int, progress: int) -> int:
        """Exponential backoff (30s/60s/120s). Returns the new consecutive-block count."""
        blocks += 1
        if blocks >= MAX_CONSECUTIVE_BLOCKS:
            raise SyncBlockedError(
                "Cloudflare repeatedly blocked access. Sync stopped for safety. "
                "Please wait a moment and try again (already fetched records have been saved)."
            )
        wait = 30 * (2 ** (blocks - 1))
        self._sleep_with_heartbeat(
            q,
            wait,
            progress,
            f"Cloudflare challenge/block detected (attempt {blocks}); waiting before retry",
        )
        return blocks

    def _fetch_with_block_retry(
        self,
        q: queue.Queue,
        url: str,
        blocks: int,
        progress: int,
        *,
        referer: str | None = None,
        is_ajax: bool = False,
        method: str = "GET",
        data: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
    ) -> tuple[httpx.Response | None, int]:
        """Fetches a URL with Cloudflare backoff retries; returns (None, blocks) if cancelled."""
        while not self._cancel_event.is_set():
            res = self.session.fetch_html(
                url,
                referer=referer,
                is_ajax=is_ajax,
                method=method,
                data=data,
                params=params,
            )
            if not self._is_blocked(res):
                return res, 0
            blocks = self._handle_block(q, blocks, progress)
        return None, blocks

    def _reconcile_open_cases(
        self,
        q: queue.Queue,
        source_ref_nos: set[str],
        all_targets_complete: bool,
        incomplete_reasons: list[str],
        *,
        seen_portal_ref_nos: set[str] | None = None,
        patterns: SyncPatternSet | None = None,
    ) -> tuple[int, int, str | None]:
        """Compares pending DB requests against synced ref_nos and auto-closes missing ones.

        Never auto-closes pending cases that were seen on the portal or filtered out
        by the current ref_no_allow patterns.
        """
        if not all_targets_complete:
            reason = "; ".join(incomplete_reasons) or "Incomplete sync data"
            logger.warning("Skipping auto-close due to incomplete sync: %s", reason)
            q.put(
                {
                    "step": "auto_close_skipped",
                    "progress": 95,
                    "message": f"Skipped auto-close: {reason}",
                    "data": {"reason": reason},
                }
            )
            return 0, 0, reason

        active_patterns = patterns or self._active_patterns
        if active_patterns is None:
            reason = "Sync patterns unavailable; skipped auto-close for safety"
            logger.warning(reason)
            return 0, 0, reason

        seen = seen_portal_ref_nos or set()
        open_cases = self._run_db(get_open_requests())
        kept_open_count = 0
        missing_ids: list[int] = []
        for case in open_cases:
            ref_no = str(case["ref_no"])
            if (
                ref_no in source_ref_nos
                or ref_no in seen
                or not active_patterns.is_allowed_ref_no(ref_no)
            ):
                kept_open_count += 1
                if ref_no not in source_ref_nos:
                    logger.info(
                        "Keeping pending request %s open (seen on portal or filtered out by active patterns)",
                        ref_no,
                    )
            else:
                missing_ids.append(int(case["id"]))

        auto_closed_count = 0
        if missing_ids:
            auto_closed_count = self._run_db(
                mark_requests_auto_closed(
                    missing_ids,
                    reason="ปิดเคสอัตโนมัติ",
                    note="ปิดเคสอัตโนมัติ",
                )
            )
            logger.info(
                "Auto-closed %d pending request(s) missing from sync source (kept %d open)",
                auto_closed_count,
                kept_open_count,
            )
        return kept_open_count, auto_closed_count, None

    def _process_row(
        self,
        q: queue.Queue,
        row: dict[str, str],
        hosp_name: str,
        target_url: str,
        current_num: int,
        denom: int,
        pct: int,
        blocks: int,
        *,
        existing_statuses: dict[str, str],
        source_ref_nos: set[str],
        seen_portal_ref_nos: set[str] | None = None,
        patterns: SyncPatternSet | None = None,
    ) -> tuple[str, int]:
        """
        Processes a single task row: filters non-allowed ref_nos, skips completed cases,
        re-fetches open (pending) cases to refresh data + audit trails, creates
        new cases, and persists immediately.
        """
        if self._cancel_event.is_set():
            return "cancelled", blocks

        active_patterns = patterns or self._active_patterns
        if active_patterns is None:
            raise SyncPatternConfigError("Active sync patterns not loaded")

        row_text = row["row_text"]
        raw_row_text = row["raw_row_text"]
        row_preview = row_text[:35]
        data_url = row["data_url"]

        row_ref_no = active_patterns.extract_ref_no(row_text)
        if row_ref_no and seen_portal_ref_nos is not None:
            seen_portal_ref_nos.add(row_ref_no)
        if row_ref_no and not active_patterns.is_allowed_ref_no(row_ref_no):
            logger.info(
                "Skipping filtered document %s in %s",
                row_ref_no,
                hosp_name,
            )
            return "skipped_filtered", blocks

        if row_ref_no:
            source_ref_nos.add(row_ref_no)
            if existing_statuses.get(row_ref_no) == "completed":
                return "skipped_existing", blocks

        q.put(
            {
                "step": "processing_item",
                "progress": pct,
                "message": f"[{hosp_name}] Fetching item {current_num}/{denom}: {row_preview}...",
                "data": {"current": current_num, "total": denom},
            }
        )

        modal_html = ""
        if data_url:
            full_data_url = urljoin(target_url, data_url)
            detail_res, blocks = self._fetch_with_block_retry(
                q,
                full_data_url,
                blocks,
                pct,
                referer=target_url,
                is_ajax=True,
            )
            if detail_res is None:
                return "cancelled", blocks
            if detail_res.status_code < 400:
                modal_html = detail_res.text or ""
            else:
                logger.warning(
                    "HTTP %s fetching data-url for row %d (%s)",
                    detail_res.status_code,
                    current_num,
                    full_data_url,
                )

        if not modal_html.strip():
            logger.warning(
                "Empty detail HTML for row %d (%s); skipping",
                current_num,
                row_preview,
            )
            q.put(
                {
                    "step": "item_error",
                    "progress": pct,
                    "message": f"Could not fetch form detail for item: {row_preview}",
                }
            )
            return "error", blocks

        record = parse_printable_html(
            modal_html, hospital_hint=hosp_name, patterns=active_patterns
        )
        audit_trails = parse_audit_trails_from_html(modal_html)

        if not record.get("Ref No") and row_ref_no:
            record["Ref No"] = row_ref_no
        if not record.get("ประเภทการขอ") or record.get("ประเภทการขอ") == "No Data":
            req_type_match = re.search(r"ประเภทการขอ:\s*([^\n]+)", raw_row_text)
            if req_type_match:
                req_type_val = req_type_match.group(1).strip()
                if req_type_val and req_type_val != "-":
                    record["ประเภทการขอ"] = req_type_val
        if not record.get("ข้อมูลเพิ่มเติม") or record.get("ข้อมูลเพิ่มเติม") == "No Data":
            more_info_match = re.search(r"ข้อมูลเพิ่มเติม:\s*([^\n]+)", raw_row_text)
            if more_info_match:
                more_info_val = more_info_match.group(1).strip()
                if more_info_val and more_info_val != "-":
                    record["ข้อมูลเพิ่มเติม"] = more_info_val

        parsed_ref_no = (record.get("Ref No") or "").strip()
        if parsed_ref_no and seen_portal_ref_nos is not None:
            seen_portal_ref_nos.add(parsed_ref_no)
        if not active_patterns.is_allowed_ref_no(parsed_ref_no):
            logger.info(
                "Skipping filtered document %s after detail parse in %s",
                parsed_ref_no,
                hosp_name,
            )
            return "skipped_filtered", blocks

        if parsed_ref_no:
            source_ref_nos.add(parsed_ref_no)
            if parsed_ref_no not in existing_statuses:
                fetched = self._run_db(
                    get_existing_request_statuses_by_ref_nos([parsed_ref_no])
                )
                existing_statuses.update(fetched)
            existing_status = existing_statuses.get(parsed_ref_no)
            if existing_status == "completed":
                return "skipped_existing", blocks
            is_existing_open = existing_status == "pending"
        else:
            is_existing_open = False

        if not (
            record.get("Ref No")
            or record.get("ชื่อผู้ขอ (ภาษาไทย)")
            or record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)")
            or record.get("รหัสพนักงานผู้ขอ")
            or record.get("เลขที่บัตรประชาชน")
        ):
            logger.warning(
                "Valid form data not detected for row %d (%s); skipping",
                current_num,
                row_preview,
            )
            q.put(
                {
                    "step": "item_error",
                    "progress": pct,
                    "message": f"Could not extract valid request fields for item: {row_preview}",
                }
            )
            return "error", blocks

        if not record.get("โรงพยาบาล") or record.get("โรงพยาบาล") == "No Data":
            record["โรงพยาบาล"] = hosp_name
        record["hospital"] = record.get("โรงพยาบาล") or hosp_name

        saved = self._run_db(save_or_update_batch([record]))
        if parsed_ref_no and not is_existing_open:
            existing_statuses[parsed_ref_no] = "pending"
        if parsed_ref_no and audit_trails:
            try:
                self._run_db(save_request_audit_trails(parsed_ref_no, audit_trails))
            except Exception as ate:
                logger.warning(
                    "Could not save audit trails for %s: %s",
                    parsed_ref_no,
                    ate,
                )

        q.put(
            {
                "step": "item_success",
                "progress": pct,
                "message": (
                    f"{'Refreshed' if is_existing_open else 'Extracted'} item: "
                    f"{parsed_ref_no or record.get('ชื่อผู้ขอ (ภาษาไทย)') or row_preview}"
                ),
                "data": {"record": record},
            }
        )
        if is_existing_open:
            return "refreshed_open", blocks
        return ("saved" if saved > 0 else "processed"), blocks

    @staticmethod
    def _emit_cancelled(q: queue.Queue, progress: int) -> None:
        """Pushes a standardized cancellation event onto the sync event queue."""
        q.put(
            {
                "step": "cancelled",
                "progress": progress,
                "message": "Sync cancelled by user.",
            }
        )

    def _authenticate_portal(self, q: queue.Queue) -> bool:
        """Runs portal SSO authentication and emits start/error/success events."""
        q.put(
            {
                "step": "auth",
                "progress": 5,
                "message": "Connecting to portal & authenticating via SSO...",
            }
        )

        logged_in, auth_msg = self.session.login()
        if not logged_in:
            q.put(
                {
                    "step": "error",
                    "progress": 0,
                    "message": f"Login failed: {auth_msg}",
                    "error": auth_msg,
                }
            )
            return False

        q.put(
            {
                "step": "auth_success",
                "progress": 15,
                "message": "SSO authentication successful. Fetching task queue...",
            }
        )
        return True

    def _run_sync_worker(self, q: queue.Queue) -> None:
        """Runs HTTP-based sync in a dedicated background thread."""
        try:
            # Always load active patterns fresh from DB per job (fail-fast before login/reconcile)
            if self._patterns is not None:
                patterns = self._patterns
                patterns.validate_required()
            else:
                patterns = self._run_db(load_active_sync_patterns(require_all=True))
            self._active_patterns = patterns

            if not self._authenticate_portal(q):
                return

            targets = SYNC_TARGETS

            all_saved_count = 0
            refreshed_open_count = 0
            all_discovered = 0
            skipped_total = 0
            skipped_filtered = 0
            blocks = 0
            source_ref_nos: set[str] = set()
            seen_portal_ref_nos: set[str] = set()
            existing_statuses: dict[str, str] = {}
            all_targets_complete = True
            incomplete_reasons: list[str] = []

            for t_idx, (hosp_name, target_url) in enumerate(targets):
                if self._cancel_event.is_set():
                    self._emit_cancelled(q, 20)
                    return

                q.put(
                    {
                        "step": "navigating",
                        "progress": 20 + int((t_idx / len(targets)) * 10),
                        "message": f"Fetching {hosp_name} task queue: {target_url}...",
                    }
                )

                page_res, blocks = self._fetch_with_block_retry(
                    q, target_url, blocks, 25
                )
                if page_res is None:
                    self._emit_cancelled(q, 25)
                    return

                if page_res.status_code >= 400:
                    all_targets_complete = False
                    incomplete_reasons.append(
                        f"{hosp_name} returned HTTP {page_res.status_code}"
                    )
                    q.put(
                        {
                            "step": "item_error",
                            "progress": 30,
                            "message": f"Failed to fetch {hosp_name} queue (HTTP {page_res.status_code}).",
                        }
                    )
                    continue

                rows, total_rows, next_page_url = _extract_table_rows(
                    page_res.text, str(page_res.url)
                )
                ajax_info = (
                    _discover_datatables_ajax(page_res.text, str(page_res.url))
                    if not rows
                    else None
                )

                # If table body was empty, try DataTables AJAX endpoint
                use_load_more = False
                load_more_url = urljoin(target_url, "LoadMore")
                load_more_cursor: str | None = "2100-01-01T00:00:00"
                load_more_count = 50

                if not rows and ajax_info is not None:
                    ajax_url, ajax_method, ajax_extra = ajax_info
                    ajax_params = {
                        "draw": "1",
                        "start": "0",
                        "length": "100",
                        **ajax_extra,
                    }
                    ajax_res, blocks = self._fetch_with_block_retry(
                        q,
                        ajax_url,
                        blocks,
                        30,
                        referer=target_url,
                        is_ajax=True,
                        method=ajax_method,
                        data=ajax_params if ajax_method == "POST" else None,
                        params=ajax_params if ajax_method == "GET" else None,
                    )
                    if ajax_res is None:
                        self._emit_cancelled(q, 30)
                        return
                    if ajax_res.status_code < 400:
                        try:
                            rows, total_rows = _extract_rows_from_datatables_json(
                                ajax_res.json()
                            )
                        except (ValueError, json.JSONDecodeError):
                            rows, total_rows, next_page_url = _extract_table_rows(
                                ajax_res.text, str(ajax_res.url)
                            )
                            ajax_info = None
                    else:
                        ajax_info = None

                # Fallback to Card View Task/LoadMore cursor pagination
                if not rows:
                    lm_res, blocks = self._fetch_with_block_retry(
                        q,
                        load_more_url,
                        blocks,
                        30,
                        referer=target_url,
                        is_ajax=True,
                        params={
                            "filter": "MyTask",
                            "count": str(load_more_count),
                            "keyword": "",
                            "formSearchStatus": "",
                            "modified": load_more_cursor or "2100-01-01T00:00:00",
                        },
                    )
                    if lm_res is None:
                        q.put(
                            {
                                "step": "cancelled",
                                "progress": 30,
                                "message": "Sync cancelled by user.",
                            }
                        )
                        return
                    if lm_res.status_code < 400 and lm_res.text.strip():
                        rows, next_cursor = _extract_card_rows(lm_res.text)
                        if rows:
                            use_load_more = True
                            total_rows = len(rows)
                            load_more_cursor = (
                                next_cursor
                                if next_cursor and next_cursor != load_more_cursor
                                else None
                            )

                all_discovered += total_rows
                logger.info("Found %d valid rows in %s", total_rows, hosp_name)

                if total_rows == 0 or not rows:
                    all_targets_complete = False
                    incomplete_reasons.append(
                        f"{hosp_name} returned 0 rows (empty queue guard)"
                    )
                    q.put(
                        {
                            "step": "no_rows",
                            "progress": 35,
                            "message": f"No request rows found in {hosp_name} table.",
                        }
                    )
                    continue

                q.put(
                    {
                        "step": "discovered",
                        "progress": 35,
                        "message": f"Found {total_rows} request rows in {hosp_name}. Processing...",
                        "data": {"total": total_rows, "hospital": hosp_name},
                    }
                )

                pct = 35
                current_num = 0
                page_num = 1
                ajax_start = 0

                while rows and page_num <= 200:
                    page_refs = []
                    for r in rows:
                        extracted = patterns.extract_ref_no(r["row_text"])
                        if not extracted:
                            continue
                        seen_portal_ref_nos.add(extracted)
                        if (
                            patterns.is_allowed_ref_no(extracted)
                            and extracted not in existing_statuses
                        ):
                            page_refs.append(extracted)
                    if page_refs:
                        existing_statuses.update(
                            self._run_db(
                                get_existing_request_statuses_by_ref_nos(page_refs)
                            )
                        )

                    for row in rows:
                        if self._cancel_event.is_set():
                            q.put(
                                {
                                    "step": "cancelled",
                                    "progress": pct,
                                    "message": "Sync cancelled by user.",
                                }
                            )
                            return

                        current_num += 1
                        denom = max(total_rows, current_num)
                        pct = 35 + int((current_num / denom) * 55)

                        outcome, blocks = self._process_row(
                            q,
                            row,
                            hosp_name,
                            target_url,
                            current_num,
                            denom,
                            pct,
                            blocks,
                            existing_statuses=existing_statuses,
                            source_ref_nos=source_ref_nos,
                            seen_portal_ref_nos=seen_portal_ref_nos,
                            patterns=patterns,
                        )
                        if outcome == "cancelled":
                            q.put(
                                {
                                    "step": "cancelled",
                                    "progress": pct,
                                    "message": "Sync cancelled by user.",
                                }
                            )
                            return
                        if outcome == "saved":
                            all_saved_count += 1
                        elif outcome == "refreshed_open":
                            refreshed_open_count += 1
                        elif outcome == "skipped_filtered":
                            skipped_filtered += 1
                        elif outcome == "skipped_existing":
                            skipped_total += 1

                    if use_load_more:
                        if not load_more_cursor or len(rows) < load_more_count:
                            break
                        page_num += 1
                        if page_num > 200:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} exceeded max page limit (200)"
                            )
                            break
                        lm_res, blocks = self._fetch_with_block_retry(
                            q,
                            load_more_url,
                            blocks,
                            pct,
                            referer=target_url,
                            is_ajax=True,
                            params={
                                "filter": "MyTask",
                                "count": str(load_more_count),
                                "keyword": "",
                                "formSearchStatus": "",
                                "modified": load_more_cursor,
                            },
                        )
                        if lm_res is None:
                            q.put(
                                {
                                    "step": "cancelled",
                                    "progress": pct,
                                    "message": "Sync cancelled by user.",
                                }
                            )
                            return
                        if lm_res.status_code >= 400 or not lm_res.text.strip():
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} LoadMore pagination failed (HTTP {lm_res.status_code})"
                            )
                            break
                        rows, next_cursor = _extract_card_rows(lm_res.text)
                        if (
                            not rows
                            or not next_cursor
                            or next_cursor == load_more_cursor
                        ):
                            if len(rows) >= load_more_count and (
                                not next_cursor or next_cursor == load_more_cursor
                            ):
                                all_targets_complete = False
                                incomplete_reasons.append(
                                    f"{hosp_name} LoadMore cursor stalled"
                                )
                            break
                        load_more_cursor = next_cursor
                        total_rows += len(rows)
                        all_discovered += len(rows)
                    elif ajax_info is not None:
                        ajax_start += len(rows)
                        if ajax_start >= total_rows:
                            break
                        ajax_url, ajax_method, ajax_extra = ajax_info
                        page_num += 1
                        if page_num > 200:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} exceeded max page limit (200)"
                            )
                            break
                        ajax_params = {
                            "draw": str(page_num),
                            "start": str(ajax_start),
                            "length": "100",
                            **ajax_extra,
                        }
                        next_res, blocks = self._fetch_with_block_retry(
                            q,
                            ajax_url,
                            blocks,
                            pct,
                            referer=target_url,
                            is_ajax=True,
                            method=ajax_method,
                            data=ajax_params if ajax_method == "POST" else None,
                            params=ajax_params if ajax_method == "GET" else None,
                        )
                        if next_res is None:
                            q.put(
                                {
                                    "step": "cancelled",
                                    "progress": pct,
                                    "message": "Sync cancelled by user.",
                                }
                            )
                            return
                        if next_res.status_code >= 400:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} DataTables AJAX failed (HTTP {next_res.status_code})"
                            )
                            break
                        try:
                            rows, _ = _extract_rows_from_datatables_json(
                                next_res.json()
                            )
                        except (ValueError, json.JSONDecodeError):
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} DataTables AJAX JSON parse error"
                            )
                            break
                        if not rows and ajax_start < total_rows:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} DataTables AJAX returned empty page early"
                            )
                            break
                    elif next_page_url:
                        page_num += 1
                        if page_num > 200:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} exceeded max page limit (200)"
                            )
                            break
                        next_res, blocks = self._fetch_with_block_retry(
                            q, next_page_url, blocks, pct, referer=target_url
                        )
                        if next_res is None:
                            q.put(
                                {
                                    "step": "cancelled",
                                    "progress": pct,
                                    "message": "Sync cancelled by user.",
                                }
                            )
                            return
                        if next_res.status_code >= 400:
                            all_targets_complete = False
                            incomplete_reasons.append(
                                f"{hosp_name} pagination failed (HTTP {next_res.status_code})"
                            )
                            break
                        rows, _, next_page_url = _extract_table_rows(
                            next_res.text, str(next_res.url)
                        )
                    else:
                        break

            kept_open_count, auto_closed_count, auto_close_skipped_reason = (
                self._reconcile_open_cases(
                    q,
                    source_ref_nos,
                    all_targets_complete,
                    incomplete_reasons,
                    seen_portal_ref_nos=seen_portal_ref_nos,
                    patterns=patterns,
                )
            )

            detail_parts = [f"skipped {skipped_total} existing"]
            if refreshed_open_count > 0:
                detail_parts.append(f"refreshed {refreshed_open_count} open")
            if skipped_filtered > 0:
                detail_parts.append(f"{skipped_filtered} non-ITU")
            if auto_close_skipped_reason:
                detail_parts.append("auto-close skipped")
            else:
                detail_parts.append(f"kept {kept_open_count} open")
                detail_parts.append(f"auto-closed {auto_closed_count}")
            q.put(
                {
                    "step": "completed",
                    "progress": 100,
                    "message": f"Sync completed! Saved {all_saved_count} new records "
                    f"({', '.join(detail_parts)}).",
                    "data": {
                        "saved_count": all_saved_count,
                        "refreshed_open_count": refreshed_open_count,
                        "skipped_existing": skipped_total,
                        "skipped_filtered": skipped_filtered,
                        "total_discovered": all_discovered,
                        "scope": self.hospital_scope,
                        "kept_open_count": kept_open_count,
                        "auto_closed_count": auto_closed_count,
                        "auto_close_skipped_reason": auto_close_skipped_reason,
                    },
                }
            )

        except Exception as e:
            if self._cancel_event.is_set():
                q.put(
                    {
                        "step": "cancelled",
                        "progress": 0,
                        "message": "Sync cancelled by user.",
                    }
                )
            else:
                logger.exception("Unexpected error in sync worker")
                q.put(
                    {
                        "step": "error",
                        "progress": 0,
                        "message": f"System error: {str(e)}",
                        "error": str(e),
                    }
                )
        finally:
            self.session.close()
            q.put(None)

    def run_sync_events(
        self,
        event_queue: queue.Queue[dict[str, Any] | None],
        loop: asyncio.AbstractEventLoop | None = None,
    ) -> None:
        """Public synchronous entry point that publishes progress events to a queue."""
        if loop is not None:
            self._loop = loop
        self._run_sync_worker(event_queue)

    async def run_sync_stream(self) -> AsyncGenerator[dict[str, Any], None]:
        """
        Asynchronous generator that runs the sync worker in a dedicated thread,
        streaming SSE events back to the async loop without blocking.
        """
        self._loop = asyncio.get_running_loop()
        q: queue.Queue[dict[str, Any] | None] = queue.Queue(maxsize=512)
        worker_thread = threading.Thread(
            target=self.run_sync_events,
            args=(q, self._loop),
            daemon=True,
        )
        worker_thread.start()

        while True:
            item = await asyncio.to_thread(q.get)
            if item is None:
                break
            yield item
