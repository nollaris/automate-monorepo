"""
Paolo Automate Sync Service: Connects to https://automate.paolohospital.com/ and
https://automate.phyathai.com/ via OIDC SSO, navigates to /th/Task/MyTask,
clicks rows to open task modals, triggers the Print action (a.btn-print-small),
renders PDFs, and saves records into PostgreSQL.

Executes Playwright in a dedicated background worker thread with WindowsProactorEventLoopPolicy
to completely eliminate Windows SelectorEventLoop NotImplementedError.
"""

import asyncio
import logging
import os
import queue
import random
import re
import sys
import tempfile
import threading
from collections.abc import AsyncGenerator
from time import sleep
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from ..config import (
    PAOLO_AUTH_URL,
    PAOLO_BASE_URL,
    PAOLO_BATCH_COOLDOWN,
    PAOLO_BATCH_SIZE,
    PAOLO_MAX_DELAY,
    PAOLO_MAX_ITEMS,
    PAOLO_MIN_DELAY,
    PAOLO_PASSWORD,
    PAOLO_SKIP_EXISTING,
    PAOLO_USERNAME,
)
from ..database import get_record_by_ref_no, save_or_update_batch
from ..form_parser import COLUMNS, parse_form_pdf

logger = logging.getLogger("paolo_sync_service")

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
        "name": "ทั้งหมด (All Hospitals)",
        "targets": [
            ("เปาโล", "https://automate.paolohospital.com/th/Task/MyTask"),
            ("พญาไท", "https://automate.phyathai.com/th/Task/MyTask"),
        ],
    },
    "paolo": {
        "name": "เปาโล",
        "targets": [
            ("เปาโล", "https://automate.paolohospital.com/th/Task/MyTask"),
        ],
    },
    "phyathai": {
        "name": "พญาไท",
        "targets": [
            ("พญาไท", "https://automate.phyathai.com/th/Task/MyTask"),
        ],
    },
    "prasit": {
        "name": "ประสิทธิพัฒนา",
        "targets": [
            ("ประสิทธิพัฒนา", "https://automate.paolohospital.com/th/Task/MyTask"),
        ],
    },
}

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)


class PaoloSession:
    """Manages HTTP authentication and session state for automate.paolohospital.com."""

    def __init__(
        self,
        base_url: str = PAOLO_BASE_URL,
        auth_url: str = PAOLO_AUTH_URL,
        username: str | None = None,
        password: str | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.auth_url = auth_url.rstrip("/")
        self.username = username or PAOLO_USERNAME
        self.password = password or PAOLO_PASSWORD
        self.client = httpx.Client(
            follow_redirects=True,
            timeout=30.0,
            headers={
                "User-Agent": DEFAULT_USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7",
            },
        )
        self.is_authenticated = False
        self.cookies_list: list[dict[str, Any]] = []

    def get_cookies_list(self) -> list[dict[str, Any]]:
        """
        Safely extracts all cookies from the underlying CookieJar without triggering
        CookieConflict (e.g. when Cloudflare sets __cf_bm on multiple domains).
        """
        cookie_list = []
        for cookie in self.client.cookies.jar:
            domain = (
                cookie.domain
                or urlparse(self.base_url).hostname
                or "automate.paolohospital.com"
            )
            if domain.startswith("."):
                domain = domain[1:]
            cookie_list.append(
                {
                    "name": cookie.name,
                    "value": cookie.value,
                    "domain": domain,
                    "path": cookie.path or "/",
                }
            )
        return cookie_list

    def close(self):
        self.client.close()

    def login(self) -> tuple[bool, str]:
        """
        Executes OpenID Connect flow:
        1. Access base_url -> redirects to IdentityServer /Account/Login?ReturnUrl=...
        2. Scrapes __RequestVerificationToken and ReturnUrl
        3. POST credentials to IdentityServer
        4. Handles OIDC form_post auto-submit to base_url/signin-oidc
        5. Confirms authenticated session cookie
        """
        if not self.username or not self.password:
            return (
                False,
                "Username or Password not provided (check .env or UI credentials)",
            )

        try:
            logger.info("Step 1: Accessing initial portal %s", self.base_url)
            init_res = self.client.get(self.base_url)

            # Check if redirected to auth login page
            current_url = str(init_res.url)
            logger.info("Redirected to: %s", current_url)

            soup = BeautifulSoup(init_res.text, "html.parser")
            login_form = soup.find("form")
            if not login_form:
                if "btnlogin" not in init_res.text and "Password" not in init_res.text:
                    self.is_authenticated = True
                    self.cookies_list = self.get_cookies_list()
                    return True, "Already authenticated"
                return False, "Could not find login form on page"

            # Extract __RequestVerificationToken and ReturnUrl
            token_input = soup.find("input", {"name": "__RequestVerificationToken"})
            return_url_input = soup.find("input", {"name": "ReturnUrl"})

            if not token_input:
                return (
                    False,
                    "Could not extract __RequestVerificationToken from login page",
                )

            verification_token = token_input.get("value", "")
            return_url = return_url_input.get("value", "") if return_url_input else ""

            post_url = login_form.get("action") or current_url
            if not post_url.startswith("http"):
                post_url = urljoin(current_url, post_url)

            logger.info("Step 2: Submitting credentials to %s", post_url)
            login_payload = {
                "Username": self.username,
                "Password": self.password,
                "ReturnUrl": return_url,
                "__RequestVerificationToken": verification_token,
                "button": "login",
            }

            login_res = self.client.post(
                post_url,
                data=login_payload,
                headers={"Referer": current_url, "Origin": self.auth_url},
            )

            # Check if IdentityServer returned OIDC form_post
            post_soup = BeautifulSoup(login_res.text, "html.parser")
            oidc_form = post_soup.find("form")

            if oidc_form and (
                "signin-oidc" in (oidc_form.get("action") or "")
                or "id_token" in login_res.text
            ):
                oidc_action = oidc_form.get("action", "")
                if not oidc_action.startswith("http"):
                    oidc_action = urljoin(str(login_res.url), oidc_action)

                logger.info("Step 3: Completing OIDC callback to %s", oidc_action)
                oidc_data = {}
                for inp in oidc_form.find_all("input"):
                    name = inp.get("name")
                    if name:
                        oidc_data[name] = inp.get("value", "")

                oidc_res = self.client.post(oidc_action, data=oidc_data)
                logger.info(
                    "OIDC callback status: %s (final url: %s)",
                    oidc_res.status_code,
                    oidc_res.url,
                )

            # Check if login succeeded
            self.cookies_list = self.get_cookies_list()

            if (
                "Invalid username or password" in login_res.text
                or "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" in login_res.text
            ):
                return False, "Invalid username or password (ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง)"

            self.is_authenticated = True
            return True, "Login successful"

        except Exception as e:
            logger.exception("Error during Paolo login")
            return False, f"Login error: {str(e)}"


def parse_printable_html(html_text: str, hospital_hint: str = "") -> dict[str, str]:
    """
    Fallback extractor: Extracts request form fields directly from Printable HTML
    using BeautifulSoup, matching the standard 16 columns.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    record: dict[str, str] = {col: "" for col in COLUMNS}
    record["hospital"] = hospital_hint
    record["โรงพยาบาล"] = hospital_hint

    text = soup.get_text(separator="\n")

    # Ref No pattern: e.g. ITUPTP-26-00499 or similar
    ref_match = re.search(
        r"(?:Ref\s*No\.?|Request\s*No\.?|เลขที่(?:คำขอ|อ้างอิง)?)\s*[:.]?\s*([A-Za-z0-9_-]{5,30})",
        text,
        re.I,
    )
    if ref_match:
        record["Ref No"] = ref_match.group(1).strip()
    else:
        for td in soup.find_all(["td", "th", "span", "div"]):
            val = td.get_text(strip=True)
            if re.match(r"^[A-Za-z]{3,8}-\d{2}-\d{4,8}$", val):
                record["Ref No"] = val
                break

    # Employee ID: 4-12 digits
    emp_match = re.search(
        r"(?:รหัสพนักงาน(?:ผู้ขอ)?|Emp(?:\.|loyee)?\s*ID)\s*[:.]?\s*(\d{4,12})",
        text,
        re.I,
    )
    if emp_match:
        record["รหัสพนักงานผู้ขอ"] = emp_match.group(1).strip()

    # Thai Name: Supports titles/prefixes (นาย/นางสาว/นพ./พญ./ดร.), compound words, and spaced labels
    th_name_match = re.search(
        r"(?:ชื่อ\s*[-–]?\s*(?:นาม)?สกุล|ชื่อผู้ขอ(?:ใช้งาน)?|ชื่อพนักงาน)\s*(?:\(\s*ภาษาไทย\s*\))?\s*[:.]?\s*"
        r"((?:นาย|นางสาว|นาง|นพ\.|พญ\.|ดร\.|ทพ\.|ทพญ\.|ภก\.|ภญ\.|[ก-๙]{2,})[^\n\r<]{2,60})",
        text,
    )
    if th_name_match:
        raw_th = th_name_match.group(1).strip()
        for stop_word in [
            "รหัสพนักงาน",
            "Emp",
            "ตำแหน่ง",
            "เลขที่บัตร",
            "Citizen",
            "Name",
            "สังกัด",
            "ฝ่าย",
            "แผนก",
            "E-mail",
            "Email",
            "เลือกโรงพยาบาล",
        ]:
            if stop_word in raw_th:
                raw_th = raw_th.split(stop_word)[0].strip()
        record["ชื่อผู้ขอ (ภาษาไทย)"] = re.sub(r"[:\-\s]+$", "", raw_th).strip()

    # English Name: Supports full names and spaced labels
    en_name_match = re.search(
        r"(?:Name\s*[-–]?\s*Surname|Full\s*Name|Name\s*\(\s*English\s*\)|ชื่อผู้ขอ\s*\(\s*ภาษาอังกฤษ\s*\)|ชื่อ\s*[-–]?\s*(?:นาม)?สกุล\s*\(\s*ภาษาอังกฤษ\s*\))\s*[:.]?\s*"
        r"([A-Za-z.]{2,}(?:\s+[A-Za-z.]{2,}){1,5})",
        text,
        re.I,
    )
    if en_name_match:
        raw_en = en_name_match.group(1).strip()
        for stop_word in [
            "Emp",
            "Position",
            "Citizen",
            "Department",
            "Division",
            "Ref",
            "Hospital",
        ]:
            if stop_word in raw_en:
                raw_en = raw_en.split(stop_word)[0].strip()
        record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] = re.sub(r"[:\-\s]+$", "", raw_en).strip()

    # Citizen ID: 13 digits
    cid_match = re.search(
        r"(?:เลขที่บัตรประชาชน|เลขประจำตัวประชาชน|Citizen\s*ID)\s*[:.]?\s*(\d[\d\-\s]{11,18}\d)",
        text,
        re.I,
    )
    if cid_match:
        clean_cid = re.sub(r"\D", "", cid_match.group(1))
        if len(clean_cid) == 13:
            record["เลขที่บัตรประชาชน"] = clean_cid

    # Department / Division / Affiliation / Position
    def clean_html_field(raw_str: str) -> str:
        s = raw_str.strip()
        for stop_word in [
            "ฝ่าย",
            "แผนก",
            "สังกัด",
            "ตำแหน่ง",
            "เบอร์โทร",
            "E-mail",
            "Email",
            "Code แผนก",
            "ระบุผู้อนุมัติ",
            "Domain",
            "Internet",
            "VPN",
        ]:
            if stop_word in s:
                s = s.split(stop_word)[0].strip()
        return re.sub(r"^[:\-\s/]+|[:\-\s/]+$", "", s).strip()

    pos_match = re.search(r"ตำแหน่ง\s*[:.]?\s*([^\n\r,]+)", text)
    if pos_match:
        record["ตำแหน่ง"] = clean_html_field(pos_match.group(1))

    affil_match = re.search(r"สังกัด(?:\s*/\s*ฝ่าย)?\s*[:.]?\s*([^\n\r,]+)", text)
    if affil_match:
        record["สังกัด"] = clean_html_field(affil_match.group(1))

    div_match = re.search(r"ฝ่าย(?:\s*/\s*(?:ส่วน|งาน))?\s*[:.]?\s*([^\n\r,]+)", text)
    if div_match:
        record["ฝ่าย"] = clean_html_field(div_match.group(1))

    dept_match = re.search(r"แผนก(?:\s*/\s*(?:คลินิก|หน่วย))?\s*[:.]?\s*([^\n\r,]+)", text)
    if dept_match:
        record["แผนก"] = clean_html_field(dept_match.group(1))

    sec_match = re.search(r"ส่วน(?:\s*/\s*งาน)?\s*[:.]?\s*([^\n\r,]+)", text)
    raw_sec = clean_html_field(sec_match.group(1)) if sec_match else ""

    # Priority hierarchy for ฝ่าย (Division): ฝ่าย > แผนก > ส่วน
    raw_div = record.get("ฝ่าย", "")
    raw_dept = record.get("แผนก", "")
    if raw_div:
        record["ฝ่าย"] = raw_div
    elif raw_dept:
        record["ฝ่าย"] = raw_dept
    elif raw_sec:
        record["ฝ่าย"] = raw_sec

    # Request Type from Radio/Checkbox or Text
    req_type = ""
    for cb in soup.find_all("input", {"type": ["checkbox", "radio"]}):
        is_checked = cb.has_attr("checked") or cb.get("value") in ("1", "true", "on")
        lbl_text = ""
        parent = cb.parent
        if parent:
            lbl_text = parent.get_text(strip=True)
        if not lbl_text and cb.get("id"):
            lbl = soup.find("label", {"for": cb.get("id")})
            if lbl:
                lbl_text = lbl.get_text(strip=True)
        if is_checked and lbl_text:
            if "Username" in lbl_text:
                req_type = "ขอ Username"
                break
            elif "Reset" in lbl_text:
                req_type = "ขอ Reset Password"
                break
            elif any(k in lbl_text for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]):
                req_type = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
                break
            elif any(k in lbl_text for k in ["ยกเลิก", "ลบ"]):
                req_type = "ขอยกเลิกผู้ใช้"
                break

    if not req_type:
        from ..form_parser import CHECK_REGEX

        for type_name, pats in [
            ("ขอ Username", [r"ขอ\s*Username", r"\bUsername\b"]),
            ("ขอ Reset Password", [r"ขอ\s*Reset\s*Password", r"Reset\s*Password"]),
            ("ขอเพิ่ม/เปลี่ยนสิทธิ์", [r"ขอ(?:สิทธิ์)?เพิ่ม(?:เติม)?(?:/เปลี่ยนสิทธิ์)?", r"เพิ่มสิทธิ์"]),
            ("ขอยกเลิกผู้ใช้", [r"ขอยกเลิก(?:ผู้ใช้|สิทธิ์)?", r"ยกเลิกการใช้งาน", r"ยกเลิกผู้ใช้"]),
        ]:
            for p in pats:
                if re.search(
                    rf"({CHECK_REGEX})\s*{p}|{p}\s*({CHECK_REGEX})", text, re.I
                ):
                    req_type = type_name
                    break
            if req_type:
                break

    if req_type:
        record["ประเภทการขอ"] = req_type

    # Checkboxes / Request options
    for cb in soup.find_all("input", {"type": "checkbox"}):
        is_checked = cb.has_attr("checked") or cb.get("value") in ("1", "true", "on")
        label_text = ""
        parent = cb.parent
        if parent:
            label_text = parent.get_text(strip=True)
        if not label_text and cb.get("id"):
            lbl = soup.find("label", {"for": cb.get("id")})
            if lbl:
                label_text = lbl.get_text(strip=True)

        if is_checked and label_text:
            if "AD" in label_text or "Domain" in label_text:
                record["Domain Phyathai (AD)"] = "Y"
            if "Internet" in label_text:
                record["Internet"] = "Y"
            if "E-mail" in label_text or "Email" in label_text:
                record["E-mail (มีค่าใช้จ่าย)"] = "Y"
            if "External" in label_text or "Web" in label_text:
                record["External Web App"] = "Y"
            if "VPN" in label_text:
                record["VPN (เฉพาะรังสีแพทย์)"] = "Y"

    return record


class PaoloSyncService:
    """
    Orchestrates syncing requests from /th/Task/MyTask into PostgreSQL.
    Executes in a dedicated background worker thread with WindowsProactorEventLoopPolicy.
    """

    def __init__(
        self,
        username: str | None = None,
        password: str | None = None,
        hospital_scope: str = "paolo",
        headless: bool = True,
    ):
        self.username = username
        self.password = password
        self.hospital_scope = hospital_scope.lower()
        self.headless = headless
        self.session = PaoloSession(username=self.username, password=self.password)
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
    def _is_blocked(page) -> bool:
        """True when Cloudflare is showing a challenge / rate-limit page."""
        try:
            haystack = (page.title() + " " + page.content()[:4000]).lower()
        except Exception:
            return False
        return any(marker in haystack for marker in BLOCK_MARKERS)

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
                        "message": f"{why} (เหลืออีก ~{int(remaining)} วินาที)",
                    }
                )

    def _polite_pause(self, q: queue.Queue, processed: int, progress: int) -> None:
        """Jittered delay between rows + longer cooldown after every batch."""
        if self._cancel_event.is_set():
            return
        sleep(random.uniform(PAOLO_MIN_DELAY, PAOLO_MAX_DELAY))
        if self._cancel_event.is_set():
            return
        if PAOLO_BATCH_SIZE > 0 and processed % PAOLO_BATCH_SIZE == 0:
            self._sleep_with_heartbeat(
                q,
                PAOLO_BATCH_COOLDOWN,
                progress,
                f"พักเครื่องหลังดึงครบ {processed} รายการ เพื่อไม่ให้ติด rate limit ของ Cloudflare",
            )

    def _handle_block(self, q: queue.Queue, page, blocks: int, progress: int) -> int:
        """Exponential backoff (30s/60s/120s). Returns the new consecutive-block count."""
        blocks += 1
        if blocks >= MAX_CONSECUTIVE_BLOCKS:
            raise SyncBlockedError(
                "Cloudflare ปิดกั้นการเข้าถึงต่อเนื่อง หยุดการทำงานเพื่อความปลอดภัย "
                "กรุณารอสักครู่แล้วลองใหม่ (ข้อมูลที่ดึงสำเร็จแล้วถูกบันทึกไว้)"
            )
        wait = 30 * (2 ** (blocks - 1))
        self._sleep_with_heartbeat(
            q,
            wait,
            progress,
            f"ตรวจพบ Cloudflare challenge/rate limit ครั้งที่ {blocks} กำลังรอก่อนลองใหม่",
        )
        return blocks

    def _run_sync_worker(self, q: queue.Queue) -> None:
        """Runs in worker thread with Proactor policy to prevent Windows SelectorEventLoop crash."""
        if sys.platform == "win32":
            asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

        try:
            # 1. Authentication
            q.put(
                {
                    "step": "auth",
                    "progress": 5,
                    "message": "กำลังเชื่อมต่อไปยัง Paolo Automate & ยืนยันตัวตน SSO...",
                }
            )

            logged_in, auth_msg = self.session.login()
            if not logged_in:
                q.put(
                    {
                        "step": "error",
                        "progress": 0,
                        "message": f"เข้าสู่ระบบไม่สำเร็จ: {auth_msg}",
                        "error": auth_msg,
                    }
                )
                q.put(None)
                return

            q.put(
                {
                    "step": "auth_success",
                    "progress": 15,
                    "message": "ยืนยันตัวตน SSO สำเร็จ กำลังเริ่มการทำงานด้วยเบราว์เซอร์...",
                }
            )

            scope_info = HOSPITAL_SCOPES.get(
                self.hospital_scope, HOSPITAL_SCOPES["paolo"]
            )
            targets = scope_info["targets"]

            all_saved_count = 0
            all_discovered = 0
            processed_total = 0
            skipped_total = 0
            blocks = 0
            cap_reached = False

            from playwright.sync_api import sync_playwright

            with sync_playwright() as p:
                browser = p.chromium.launch(
                    headless=self.headless,
                    args=[
                        "--no-sandbox",
                        "--disable-setuid-sandbox",
                        "--disable-dev-shm-usage",
                    ],
                )
                context = browser.new_context(
                    viewport={"width": 1280, "height": 800},
                    user_agent=DEFAULT_USER_AGENT,
                )

                if self.session.cookies_list:
                    try:
                        context.add_cookies(self.session.cookies_list)
                    except Exception as ce:
                        logger.debug("Could not add initial cookies: %s", ce)

                page = context.new_page()

                for t_idx, (hosp_name, target_url) in enumerate(targets):
                    if self._cancel_event.is_set():
                        q.put(
                            {
                                "step": "cancelled",
                                "progress": 20,
                                "message": "การ Sync ถูกยกเลิกโดยผู้ใช้งาน",
                            }
                        )
                        return

                    q.put(
                        {
                            "step": "navigating",
                            "progress": 20 + int((t_idx / len(targets)) * 10),
                            "message": f"กำลังเปิดหน้าตารางงานของ {hosp_name}: {target_url}...",
                        }
                    )

                    try:
                        page.goto(
                            target_url, wait_until="domcontentloaded", timeout=15000
                        )
                    except Exception as ge:
                        logger.warning("Goto timed out: %s", ge)

                    while self._is_blocked(page):
                        blocks = self._handle_block(q, page, blocks, 25)
                        try:
                            page.goto(
                                target_url, wait_until="domcontentloaded", timeout=15000
                            )
                        except Exception as ge:
                            logger.warning("Retry goto failed: %s", ge)
                    blocks = 0
                    # Check if redirected to login
                    content = page.content()
                    if "Account/Login" in page.url or "btnlogin" in content:
                        q.put(
                            {
                                "step": "browser_login",
                                "progress": 25,
                                "message": f"กำลังยืนยันตัวตนบนหน้าเว็บสำหรับ {hosp_name}...",
                            }
                        )
                        try:
                            page.fill(
                                "input#Username, input[name='Username']",
                                self.session.username,
                            )
                            page.fill(
                                "input#txtpassword, input[name='Password']",
                                self.session.password,
                            )
                            page.click(
                                "button#btnlogin, button[name='button'][value='login']"
                            )
                            page.wait_for_load_state("domcontentloaded", timeout=15000)
                            page.goto(
                                target_url, wait_until="domcontentloaded", timeout=15000
                            )
                        except Exception as le:
                            logger.warning("Browser login error: %s", le)

                    # Wait for table
                    try:
                        page.wait_for_selector("table tbody tr", timeout=12000)
                    except Exception:
                        logger.warning(
                            "Table rows selector timed out for %s", hosp_name
                        )

                    raw_rows = page.query_selector_all("table tbody tr")
                    valid_row_indices = []
                    for idx, row in enumerate(raw_rows):
                        txt = row.inner_text().strip()
                        if (
                            txt
                            and "no data" not in txt.lower()
                            and "ไม่พบข้อมูล" not in txt
                        ):
                            valid_row_indices.append(idx)

                    total_rows = len(valid_row_indices)
                    all_discovered += total_rows
                    logger.info("Found %d valid rows in %s", total_rows, hosp_name)

                    if total_rows == 0:
                        q.put(
                            {
                                "step": "no_rows",
                                "progress": 35,
                                "message": f"ไม่พบรายการคำขอในตารางของ {hosp_name}",
                            }
                        )
                        continue

                    q.put(
                        {
                            "step": "discovered",
                            "progress": 35,
                            "message": f"พบรายการคำขอใน {hosp_name} จำนวน {total_rows} รายการ กำลังเริ่มประมวลผล...",
                            "data": {"total": total_rows, "hospital": hosp_name},
                        }
                    )

                    hospital_records = []
                    pct = 35
                    with tempfile.TemporaryDirectory() as tmpdir:
                        for current_idx, row_index in enumerate(valid_row_indices):
                            if self._cancel_event.is_set():
                                q.put(
                                    {
                                        "step": "cancelled",
                                        "progress": pct,
                                        "message": "การ Sync ถูกยกเลิกโดยผู้ใช้งาน",
                                    }
                                )
                                return

                            current_num = current_idx + 1
                            pct = 35 + int((current_num / total_rows) * 55)

                            fresh_rows = page.query_selector_all("table tbody tr")
                            if row_index >= len(fresh_rows):
                                continue

                            target_row = fresh_rows[row_index]
                            row_text = (
                                target_row.inner_text().replace("\n", " ").strip()
                            )
                            row_preview = row_text[:35]

                            # Skip rows already stored -> far fewer requests per run
                            ref_match = REF_NO_RE.search(row_text)
                            if (
                                PAOLO_SKIP_EXISTING
                                and ref_match
                                and get_record_by_ref_no(ref_match.group(0))
                            ):
                                skipped_total += 1
                                continue

                            # Per-run cap: remaining rows are picked up next run
                            if PAOLO_MAX_ITEMS and processed_total >= PAOLO_MAX_ITEMS:
                                cap_reached = True
                                q.put(
                                    {
                                        "step": "cap_reached",
                                        "progress": pct,
                                        "message": f"ครบโควตา {PAOLO_MAX_ITEMS} รายการต่อรอบ "
                                        "ที่เหลือจะถูกดึงในรอบถัดไป",
                                    }
                                )
                                break

                            q.put(
                                {
                                    "step": "processing_item",
                                    "progress": pct,
                                    "message": f"[{hosp_name}] กำลังเปิดรายการที่ {current_num}/{total_rows}: {row_preview}...",
                                    "data": {
                                        "current": current_num,
                                        "total": total_rows,
                                    },
                                }
                            )

                            # Ensure previous modal is closed before opening next
                            try:
                                open_modal = page.query_selector(
                                    ".modal.show, .modal.in, div[role='dialog']:not([style*='display: none'])"
                                )
                                if open_modal:
                                    page.keyboard.press("Escape")
                                    sleep(0.3)
                            except Exception:
                                pass

                            # Click row to open modal
                            try:
                                target_row.scroll_into_view_if_needed(timeout=3000)
                                target_row.click()
                                sleep(0.8)
                            except Exception as ce:
                                logger.warning(
                                    "Could not click row %d: %s", row_index, ce
                                )

                            if self._is_blocked(page):
                                blocks = self._handle_block(q, page, blocks, pct)
                                try:
                                    page.reload(wait_until="domcontentloaded")
                                except Exception:
                                    pass
                                continue
                            blocks = 0

                            # Wait for modal to appear
                            modal_el = None
                            try:
                                modal_el = page.wait_for_selector(
                                    ".modal.show, .modal.in, div[role='dialog']:not([style*='display: none'])",
                                    state="visible",
                                    timeout=7000,
                                )
                            except Exception as me:
                                logger.debug(
                                    "Modal did not become visible within 7s: %s", me
                                )

                            # Find print button: prefer inside visible modal
                            print_btn = None
                            search_ctx = modal_el if modal_el else page
                            try:
                                print_btn = search_ctx.wait_for_selector(
                                    "a.btn-print-small, a.btn-print, a[class*='btn-print'], button[class*='btn-print']",
                                    timeout=6000,
                                )
                            except Exception:
                                pass

                            tmp_pdf = os.path.join(
                                tmpdir, f"req_{hosp_name}_{current_num}.pdf"
                            )
                            pdf_generated = False
                            pdf_error_reason = "ไม่ทราบสาเหตุ"

                            if modal_el is None:
                                pdf_error_reason = "หน้าต่าง Modal ไม่แสดงผลภายใน 7 วินาที"
                            elif print_btn is None:
                                pdf_error_reason = "ไม่พบบุ่มพิมพ์ (Selector: a.btn-print-small, a.btn-print) บนหน้าต่าง Modal"
                                try:
                                    diagnostic_elements = search_ctx.evaluate("""() => {
                                        const els = Array.from(document.querySelectorAll('.modal.show a, .modal.show button, div[role="dialog"] a, div[role="dialog"] button, a, button'));
                                        return els.slice(0, 10).map(e => ({
                                            tag: e.tagName,
                                            text: (e.textContent || '').trim().slice(0, 30),
                                            className: e.className,
                                            href: e.getAttribute('href') || '',
                                            onclick: e.getAttribute('onclick') || ''
                                        }));
                                    }""")
                                    logger.info(
                                        "Diagnostic: Buttons/links found in modal context: %s",
                                        diagnostic_elements,
                                    )
                                except Exception as de:
                                    logger.debug(
                                        "Could not collect diagnostic buttons: %s", de
                                    )

                            if print_btn:
                                try:
                                    btn_info = print_btn.evaluate("""e => ({
                                        tag: e.tagName,
                                        text: (e.textContent || '').trim(),
                                        className: e.className,
                                        href: e.getAttribute('href') || '',
                                        onclick: e.getAttribute('onclick') || ''
                                    })""")
                                    logger.info(
                                        "Found print button on row %d: %s",
                                        current_num,
                                        btn_info,
                                    )
                                except Exception:
                                    pass

                                href = print_btn.get_attribute("href")
                                if (
                                    href
                                    and href != "#"
                                    and not href.startswith("javascript:")
                                ):
                                    full_print_url = urljoin(page.url, href)
                                    print_page = context.new_page()
                                    try:
                                        print_page.goto(
                                            full_print_url,
                                            wait_until="domcontentloaded",
                                            timeout=15000,
                                        )
                                        print_page.emulate_media(media="print")
                                        print_page.pdf(
                                            path=tmp_pdf,
                                            format="A4",
                                            print_background=True,
                                        )
                                        pdf_generated = True
                                    except Exception as pfe:
                                        pdf_error_reason = f"เปิด URL พิมพ์หรือ render PDF ล้มเหลว ({href}): {pfe}"
                                        logger.warning(
                                            "Error generating PDF from href %s: %s",
                                            full_print_url,
                                            pfe,
                                        )
                                    finally:
                                        print_page.close()
                                else:
                                    try:
                                        with context.expect_page(timeout=7000) as pinfo:
                                            print_btn.click()
                                        popup = pinfo.value
                                        popup.wait_for_load_state("domcontentloaded")
                                        popup.emulate_media(media="print")
                                        popup.pdf(
                                            path=tmp_pdf,
                                            format="A4",
                                            print_background=True,
                                        )
                                        pdf_generated = True
                                        popup.close()
                                    except Exception as pe:
                                        err_str = str(pe)
                                        if "Timeout" in err_str or "timeout" in err_str:
                                            pdf_error_reason = "Timeout รอเปิดหน้าต่าง Popup พิมพ์ 7s (ปุ่มอาจไม่ได้เปิดแท็บใหม่)"
                                        else:
                                            pdf_error_reason = (
                                                f"เปิด Popup หรือ render PDF ล้มเหลว: {pe}"
                                            )
                                        logger.warning(
                                            "Popup print failed on row %d: %s",
                                            current_num,
                                            pe,
                                        )

                            record: dict[str, Any] = {}
                            if pdf_generated and os.path.exists(tmp_pdf):
                                try:
                                    record = parse_form_pdf(tmp_pdf)
                                finally:
                                    try:
                                        os.remove(tmp_pdf)
                                    except Exception:
                                        pass
                            else:
                                logger.warning(
                                    "Could not generate PDF for request row %d (%s) - Reason: %s; skipping",
                                    current_num,
                                    row_preview,
                                    pdf_error_reason,
                                )
                                q.put(
                                    {
                                        "step": "item_error",
                                        "progress": pct,
                                        "message": f"ไม่สามารถสร้างไฟล์ PDF ({pdf_error_reason}) สำหรับรายการ: {row_preview}",
                                    }
                                )

                            # Strictly use parse_form_pdf data (identical to Import/Upload feature 100%)
                            if record and (
                                record.get("Ref No")
                                or record.get("ชื่อผู้ขอ (ภาษาไทย)")
                                or record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)")
                                or record.get("รหัสพนักงานผู้ขอ")
                                or record.get("เลขที่บัตรประชาชน")
                            ):
                                if (
                                    not record.get("โรงพยาบาล")
                                    or record.get("โรงพยาบาล") == "No Data"
                                ):
                                    record["โรงพยาบาล"] = hosp_name
                                record["hospital"] = (
                                    record.get("โรงพยาบาล") or hosp_name
                                )

                                hospital_records.append(record)
                                # Persist immediately: partial progress survives a
                                # Cloudflare block / crash, and the UI table fills live.
                                all_saved_count += save_or_update_batch([record])
                                q.put(
                                    {
                                        "step": "item_success",
                                        "progress": pct,
                                        "message": f"อ่านข้อมูลสำเร็จ: {record.get('Ref No') or record.get('ชื่อผู้ขอ (ภาษาไทย)') or row_preview}",
                                        "data": {"record": record},
                                    }
                                )
                            elif pdf_generated:
                                logger.warning(
                                    "Valid form data not detected in PDF for row %d (%s); skipping",
                                    current_num,
                                    row_preview,
                                )
                                q.put(
                                    {
                                        "step": "item_error",
                                        "progress": pct,
                                        "message": f"ไม่พบข้อมูลที่ถูกต้องใน PDF สำหรับรายการ: {row_preview}",
                                    }
                                )

                            # Close modal
                            try:
                                close_btn = page.query_selector(
                                    ".modal.show button.close, .modal.show .btn-close, "
                                    ".modal.show [data-dismiss='modal'], .modal.show [data-bs-dismiss='modal'], "
                                    ".modal.show button:has-text('ปิด'), .modal.show button:has-text('Close')"
                                )
                                if close_btn:
                                    close_btn.click()
                                else:
                                    page.keyboard.press("Escape")

                                # Wait for modal & backdrop to be hidden before next iteration
                                try:
                                    page.wait_for_selector(
                                        ".modal.show, .modal.in",
                                        state="hidden",
                                        timeout=3000,
                                    )
                                except Exception:
                                    pass
                                try:
                                    page.wait_for_selector(
                                        ".modal-backdrop",
                                        state="hidden",
                                        timeout=3000,
                                    )
                                except Exception:
                                    pass
                                sleep(0.4)
                            except Exception as cle:
                                logger.debug("Error closing modal: %s", cle)

                            processed_total += 1
                            self._polite_pause(q, processed_total, pct)

                    # Records were already persisted one by one above.
                    if cap_reached:
                        break

                browser.close()

            q.put(
                {
                    "step": "completed",
                    "progress": 100,
                    "message": f"กระบวนการเสร็จสมบูรณ์! บันทึก/อัปเดต {all_saved_count} รายการ "
                    f"(ข้ามที่มีอยู่แล้ว {skipped_total} รายการ)",
                    "data": {
                        "saved_count": all_saved_count,
                        "skipped_existing": skipped_total,
                        "total_discovered": all_discovered,
                        "scope": self.hospital_scope,
                    },
                }
            )

        except Exception as e:
            logger.exception("Unexpected error in sync worker")
            q.put(
                {
                    "step": "error",
                    "progress": 0,
                    "message": f"เกิดข้อผิดพลาดในระบบ: {str(e)}",
                    "error": str(e),
                }
            )
        finally:
            self.session.close()
            q.put(None)

    async def run_sync_stream(self) -> AsyncGenerator[dict[str, Any], None]:
        """
        Asynchronous generator that runs the sync worker in a dedicated Proactor thread,
        streaming SSE events back to the async loop without blocking or NotImplementedError.
        """
        q: queue.Queue = queue.Queue()
        worker_thread = threading.Thread(
            target=self._run_sync_worker,
            args=(q,),
            daemon=True,
        )
        worker_thread.start()

        while True:
            item = await asyncio.to_thread(q.get)
            if item is None:
                break
            yield item
