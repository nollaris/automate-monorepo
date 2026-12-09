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

from ...config import PAOLO_SKIP_EXISTING
from ...database import (
    get_record_by_ref_no,
    save_or_update_batch,
    save_request_audit_trails,
)
from ...parsers.pdf_form import is_allowed_ref_no
from .html_parser import (
    _discover_datatables_ajax,
    _extract_card_rows,
    _extract_rows_from_datatables_json,
    _extract_table_rows,
    parse_audit_trails_from_html,
    parse_printable_html,
)
from .models import (
    BLOCK_MARKERS,
    HOSPITAL_SCOPES,
    MAX_CONSECUTIVE_BLOCKS,
    REF_NO_RE,
    SyncBlockedError,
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
        hospital_scope: str = "paolo",
    ):
        self.username = username
        self.password = password
        self.hospital_scope = hospital_scope.lower()
        self.session = AutomateSession(username=self.username, password=self.password)
        self._cancel_event = threading.Event()

    def cancel(self) -> None:
        """Signals the sync worker to stop immediately and closes the session."""
        self._cancel_event.set()
        try:
            self.session.close()
        except Exception:
            pass

    def is_cancelled(self) -> bool:
        return self._cancel_event.is_set()

    @staticmethod
    def _is_blocked(response: httpx.Response) -> bool:
        """True when Cloudflare is showing a challenge / rate-limit page."""
        if response.status_code == 429:
            return True
        try:
            haystack = (response.text or "")[:4000].lower()
        except Exception:
            return False
        if any(marker in haystack for marker in BLOCK_MARKERS):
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
    ) -> tuple[str, int]:
        """
        Processes a single task row: filters non-ITU, skips existing, fetches `data-url`,
        parses request + audit trails, and persists immediately.
        Returns (outcome, updated_blocks) where outcome is one of:
        'saved', 'skipped_filtered', 'skipped_existing', 'error', 'cancelled'.
        """
        if self._cancel_event.is_set():
            return "cancelled", blocks

        row_text = row["row_text"]
        raw_row_text = row["raw_row_text"]
        row_preview = row_text[:35]
        data_url = row["data_url"]

        ref_match = REF_NO_RE.search(row_text)
        if ref_match and not is_allowed_ref_no(ref_match.group(0)):
            logger.info(
                "Skipping non-ITU document %s in %s",
                ref_match.group(0),
                hosp_name,
            )
            return "skipped_filtered", blocks

        if (
            PAOLO_SKIP_EXISTING
            and ref_match
            and get_record_by_ref_no(ref_match.group(0))
        ):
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

        record = parse_printable_html(modal_html, hospital_hint=hosp_name)
        audit_trails = parse_audit_trails_from_html(modal_html)

        if not record.get("Ref No") and ref_match:
            record["Ref No"] = ref_match.group(0)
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

        if not is_allowed_ref_no(record.get("Ref No")):
            logger.info(
                "Skipping non-ITU document %s after detail parse in %s",
                record.get("Ref No"),
                hosp_name,
            )
            return "skipped_filtered", blocks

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

        saved = save_or_update_batch([record])
        if record.get("Ref No") and audit_trails:
            try:
                save_request_audit_trails(record["Ref No"], audit_trails)
            except Exception as ate:
                logger.warning(
                    "Could not save audit trails for %s: %s",
                    record.get("Ref No"),
                    ate,
                )

        q.put(
            {
                "step": "item_success",
                "progress": pct,
                "message": f"Extracted item: {record.get('Ref No') or record.get('ชื่อผู้ขอ (ภาษาไทย)') or row_preview}",
                "data": {"record": record},
            }
        )
        return ("saved" if saved > 0 else "processed"), blocks

    def _run_sync_worker(self, q: queue.Queue) -> None:
        """Runs HTTP-based sync in a dedicated background thread."""
        try:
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
                return

            q.put(
                {
                    "step": "auth_success",
                    "progress": 15,
                    "message": "SSO authentication successful. Fetching task queue...",
                }
            )

            scope_info = HOSPITAL_SCOPES.get(
                self.hospital_scope, HOSPITAL_SCOPES["paolo"]
            )
            targets = scope_info["targets"]

            all_saved_count = 0
            all_discovered = 0
            skipped_total = 0
            skipped_filtered = 0
            blocks = 0

            for t_idx, (hosp_name, target_url) in enumerate(targets):
                if self._cancel_event.is_set():
                    q.put(
                        {
                            "step": "cancelled",
                            "progress": 20,
                            "message": "Sync cancelled by user.",
                        }
                    )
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
                    q.put(
                        {
                            "step": "cancelled",
                            "progress": 25,
                            "message": "Sync cancelled by user.",
                        }
                    )
                    return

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
                        q.put(
                            {
                                "step": "cancelled",
                                "progress": 30,
                                "message": "Sync cancelled by user.",
                            }
                        )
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
                        elif outcome == "skipped_filtered":
                            skipped_filtered += 1
                        elif outcome == "skipped_existing":
                            skipped_total += 1

                    if use_load_more:
                        if not load_more_cursor or len(rows) < load_more_count:
                            break
                        page_num += 1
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
                            break
                        rows, next_cursor = _extract_card_rows(lm_res.text)
                        if (
                            not rows
                            or not next_cursor
                            or next_cursor == load_more_cursor
                        ):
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
                        try:
                            rows, _ = _extract_rows_from_datatables_json(
                                next_res.json()
                            )
                        except (ValueError, json.JSONDecodeError):
                            break
                    elif next_page_url:
                        page_num += 1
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
                        rows, _, next_page_url = _extract_table_rows(
                            next_res.text, str(next_res.url)
                        )
                    else:
                        break

            skip_parts = [f"skipped {skipped_total} existing"]
            if skipped_filtered > 0:
                skip_parts.append(f"{skipped_filtered} non-ITU")
            q.put(
                {
                    "step": "completed",
                    "progress": 100,
                    "message": f"Sync completed! Saved/updated {all_saved_count} records "
                    f"({', '.join(skip_parts)}).",
                    "data": {
                        "saved_count": all_saved_count,
                        "skipped_existing": skipped_total,
                        "skipped_filtered": skipped_filtered,
                        "total_discovered": all_discovered,
                        "scope": self.hospital_scope,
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

    def run_sync_events(self, event_queue: queue.Queue[dict[str, Any] | None]) -> None:
        """Public synchronous entry point that publishes progress events to a queue."""
        self._run_sync_worker(event_queue)

    async def run_sync_stream(self) -> AsyncGenerator[dict[str, Any], None]:
        """
        Asynchronous generator that runs the sync worker in a dedicated thread,
        streaming SSE events back to the async loop without blocking.
        """
        q: queue.Queue[dict[str, Any] | None] = queue.Queue(maxsize=512)
        worker_thread = threading.Thread(
            target=self.run_sync_events,
            args=(q,),
            daemon=True,
        )
        worker_thread.start()

        while True:
            item = await asyncio.to_thread(q.get)
            if item is None:
                break
            yield item
