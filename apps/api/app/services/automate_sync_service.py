"""
Automate Sync Service: Connects to https://automate.paolohospital.com/ and
https://automate.phyathai.com/ via OIDC SSO, fetches /th/Task/MyTask and
row JsonForm endpoints over HTTP (httpx + BeautifulSoup), extracts request
fields and audit trails, and saves records into PostgreSQL.
"""

import asyncio
import json
import logging
import queue
import re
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
    PAOLO_SKIP_EXISTING,
)
from ..database import (
    get_record_by_ref_no,
    save_or_update_batch,
    save_request_audit_trails,
)
from ..form_parser import COLUMNS, is_allowed_ref_no

logger = logging.getLogger("automate_sync_service")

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


class AutomateSession:
    """Manages HTTP authentication and session state for Automate portals."""

    def __init__(
        self,
        base_url: str = PAOLO_BASE_URL,
        auth_url: str = PAOLO_AUTH_URL,
        username: str | None = None,
        password: str | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.auth_url = auth_url.rstrip("/")
        self.username = (username or "").strip()
        self.password = password or ""
        self.client = httpx.Client(
            follow_redirects=True,
            timeout=httpx.Timeout(30.0, connect=10.0),
            limits=httpx.Limits(max_connections=5, max_keepalive_connections=2),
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

    @staticmethod
    def _is_login_response(res: httpx.Response) -> bool:
        """True if response is an IdentityServer login page."""
        return (
            "Account/Login" in str(res.url)
            or "btnlogin" in res.text
            or 'name="Password"' in res.text
        )

    def _submit_oidc_form_if_present(
        self, res: httpx.Response
    ) -> tuple[httpx.Response, bool]:
        """Auto-submits an IdentityServer OIDC form_post callback if present."""
        if self._is_login_response(res):
            return res, False

        soup = BeautifulSoup(res.text, "html.parser")
        oidc_form = soup.find("form")
        if not oidc_form:
            return res, False

        action = oidc_form.get("action") or ""
        has_id_token_input = oidc_form.find("input", {"name": "id_token"}) is not None
        if "signin-oidc" not in action and not has_id_token_input:
            return res, False

        oidc_action = (
            action if action.startswith("http") else urljoin(str(res.url), action)
        )
        logger.info("Completing OIDC form_post callback to %s", oidc_action)
        oidc_data = {
            inp.get("name"): inp.get("value", "")
            for inp in oidc_form.find_all("input")
            if inp.get("name")
        }
        oidc_res = self.client.post(oidc_action, data=oidc_data)
        logger.info(
            "OIDC callback status: %s (final url: %s)",
            oidc_res.status_code,
            oidc_res.url,
        )
        if oidc_res.status_code < 400 and not self._is_login_response(oidc_res):
            return oidc_res, True
        return oidc_res, False

    def login_at(self, target_url: str) -> tuple[bool, str]:
        """
        Executes OpenID Connect flow against `target_url`:
        1. Access target_url -> redirects to IdentityServer /Account/Login or OIDC form_post
        2. Auto-submits OIDC form_post if IdentityServer already holds an SSO session
        3. Otherwise scrapes __RequestVerificationToken and ReturnUrl, POSTs credentials
        4. Completes OIDC form_post to /signin-oidc and confirms authenticated session
        """
        if not self.username or not self.password:
            return (
                False,
                "Portal username and password are required",
            )

        try:
            logger.info("Step 1: Accessing initial portal %s", target_url)
            init_res = self.client.get(target_url)

            # IdentityServer may return an OIDC form_post directly when SSO cookie exists
            init_res, oidc_done = self._submit_oidc_form_if_present(init_res)
            if oidc_done:
                self.is_authenticated = True
                self.cookies_list = self.get_cookies_list()
                return True, "SSO form_post completed"

            current_url = str(init_res.url)
            logger.info("Redirected to: %s", current_url)

            soup = BeautifulSoup(init_res.text, "html.parser")
            login_form = soup.find("form")
            if not login_form:
                if not self._is_login_response(init_res):
                    self.is_authenticated = True
                    self.cookies_list = self.get_cookies_list()
                    return True, "Already authenticated"
                return False, "Could not find login form on page"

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

            parsed_cur = urlparse(current_url)
            origin = (
                f"{parsed_cur.scheme}://{parsed_cur.netloc}"
                if parsed_cur.scheme and parsed_cur.netloc
                else self.auth_url
            )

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
                headers={"Referer": current_url, "Origin": origin},
            )

            login_res, oidc_completed = self._submit_oidc_form_if_present(login_res)
            self.cookies_list = self.get_cookies_list()

            if (
                "Invalid username or password" in login_res.text
                or "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" in login_res.text
            ):
                return False, "Invalid username or password"

            if not oidc_completed:
                post_soup = BeautifulSoup(login_res.text, "html.parser")
                err_el = post_soup.select_one(
                    ".validation-summary-errors, .alert-danger"
                )
                err_text = err_el.get_text(" ", strip=True) if err_el else ""
                if err_text:
                    return False, f"Invalid username or password ({err_text})"
                if self._is_login_response(login_res):
                    return (
                        False,
                        "Invalid username or password (portal remained on login page)",
                    )

            self.is_authenticated = True
            return True, "Login successful"

        except Exception as e:
            logger.exception("Error during Paolo login")
            return False, f"Login error: {str(e)}"

    def login(self) -> tuple[bool, str]:
        """Authenticates against the default portal base_url."""
        return self.login_at(self.base_url)

    def fetch_html(
        self,
        url: str,
        *,
        referer: str | None = None,
        is_ajax: bool = False,
        retry_auth: bool = True,
        method: str = "GET",
        data: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
    ) -> httpx.Response:
        """
        Fetches a portal URL with session cookies, auto-submitting OIDC form_post
        redirects and re-authenticating once if the session expired or switched domains.
        """
        headers: dict[str, str] = {}
        if referer:
            headers["Referer"] = referer
        if is_ajax:
            headers["X-Requested-With"] = "XMLHttpRequest"

        if method.upper() == "POST":
            res = self.client.post(url, data=data, params=params, headers=headers)
        else:
            res = self.client.get(url, params=params, headers=headers)

        res, _ = self._submit_oidc_form_if_present(res)

        if retry_auth and (res.status_code == 401 or self._is_login_response(res)):
            logged_in, msg = self.login_at(url)
            if not logged_in:
                raise RuntimeError(f"Portal login failed for {url}: {msg}")
            return self.fetch_html(
                url,
                referer=referer,
                is_ajax=is_ajax,
                retry_auth=False,
                method=method,
                data=data,
                params=params,
            )

        self.cookies_list = self.get_cookies_list()
        return res


def _clean_jsonform_text(val: str) -> str:
    """Normalizes JsonForm field values (e.g. trims trailing '/ -' placeholders)."""
    s = re.sub(r"\s+", " ", (val or "")).strip()
    s = re.sub(r"\s*/\s*-\s*$", "", s).strip()
    return "" if s == "-" else s


def _apply_infra_token(record: dict[str, str], text: str) -> None:
    """Maps an INFRA system label or token onto the standard 5 INFRA columns."""
    if not text:
        return
    if "AD" in text or "Domain" in text:
        record["Domain Phyathai (AD)"] = "Y"
    if "Internet" in text:
        record["Internet"] = "Y"
    if "E-mail" in text or "Email" in text:
        record["E-mail (มีค่าใช้จ่าย)"] = "Y"
    if "External" in text or "Web" in text:
        record["External Web App"] = "Y"
    if "VPN" in text:
        record["VPN (เฉพาะรังสีแพทย์)"] = "Y"


def _extract_jsonform_fields(
    soup: BeautifulSoup,
    dom_controls: list[dict[str, Any]] | None,
    record: dict[str, str],
    hospital_hint: str,
) -> bool:
    """
    Extracts structured fields when the HTML comes from the Automate JsonForm
    card/endpoint (inputs like EmpID, S02_NameTH, RequestReplace, SystemInfra, etc.).
    Returns True if JsonForm controls were detected and applied.
    """
    field_vals: dict[str, str] = {}
    checked_items: list[tuple[str, str, str]] = []

    def _find_label(el) -> str:
        el_id = el.get("id")
        if el_id:
            lbl = soup.find("label", {"for": el_id})
            if lbl:
                return lbl.get_text(" ", strip=True)
        parent_lbl = el.find_parent("label")
        if parent_lbl:
            return parent_lbl.get_text(" ", strip=True)
        fg = el.find_parent(class_="form-group")
        if fg:
            lbl = fg.find(["label", "span"], class_=re.compile(r"control-label|label"))
            if lbl:
                return lbl.get_text(" ", strip=True)
        return ""

    for el in soup.find_all(["input", "textarea", "select"]):
        name = (el.get("name") or el.get("id") or "").strip()
        tag = el.name.lower()
        etype = (el.get("type") or "").lower()

        if etype in ("checkbox", "radio"):
            if el.has_attr("checked"):
                checked_items.append(
                    (name, _find_label(el), (el.get("value") or "").strip())
                )
            continue

        val = ""
        if tag == "textarea":
            val = el.get_text() or ""
        elif tag == "select":
            opt = el.find("option", selected=True)
            if opt:
                val = opt.get_text(" ", strip=True)
        else:
            val = el.get("value") or ""

        val = val.strip()
        if name and val and val != "กรุณาระบุ":
            field_vals[name] = val

    if dom_controls:
        for ctrl in dom_controls:
            name = (ctrl.get("name") or "").strip()
            ctype = (ctrl.get("type") or "").lower()
            val = (ctrl.get("value") or "").strip()
            label = (ctrl.get("label") or "").strip()
            checked = bool(ctrl.get("checked"))
            if ctype in ("checkbox", "radio"):
                if checked:
                    checked_items.append((name, label, val))
            elif name and val and val != "กรุณาระบุ":
                field_vals[name] = val

    jsonform_markers = {
        "requestnoData",
        "EmpID",
        "EmpName",
        "S02_NameTH",
        "S02_ID",
        "S04_Requestion",
        "SystemInfra",
        "S04_Detail",
    }
    if not any(k in field_vals for k in jsonform_markers):
        return False

    if field_vals.get("requestnoData"):
        record["Ref No"] = field_vals["requestnoData"]

    is_acting_on_behalf = (
        field_vals.get("RequestReplace", "").lower() == "true"
        or any(
            n == "checkbox-RequestReplace" or "ขอแทน" in lbl
            for n, lbl, _ in checked_items
        )
        or any(
            bool(field_vals.get(k))
            for k in ("S02_NameTH", "S02_NameENG", "S02_ID", "S02_IDCard")
        )
    )

    requester_fields = {
        "รหัสพนักงานผู้ขอ": _clean_jsonform_text(field_vals.get("EmpID", "")),
        "ชื่อผู้ขอ (ภาษาไทย)": _clean_jsonform_text(field_vals.get("EmpName", "")),
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": _clean_jsonform_text(field_vals.get("EmpNameENG", "")),
        "ตำแหน่ง": _clean_jsonform_text(field_vals.get("EmpPosition", "")),
        "สังกัด": _clean_jsonform_text(field_vals.get("EmpHospital", "")),
        "ฝ่าย": _clean_jsonform_text(field_vals.get("EmpDivision", "")),
        "แผนก": _clean_jsonform_text(field_vals.get("EmpDepName", "")),
    }

    raw_s02_cid = re.sub(r"\D", "", field_vals.get("S02_IDCard", ""))
    proxy_fields = {
        "รหัสพนักงานผู้ขอ": _clean_jsonform_text(field_vals.get("S02_ID", "")),
        "ชื่อผู้ขอ (ภาษาไทย)": _clean_jsonform_text(field_vals.get("S02_NameTH", "")),
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": _clean_jsonform_text(field_vals.get("S02_NameENG", "")),
        "เลขที่บัตรประชาชน": raw_s02_cid if len(raw_s02_cid) == 13 else "",
        "ตำแหน่ง": _clean_jsonform_text(field_vals.get("S02_Position", "")),
        "สังกัด": _clean_jsonform_text(
            field_vals.get("S02_Under._Display") or field_vals.get("S02_Under", "")
        ),
        "ฝ่าย": _clean_jsonform_text(
            field_vals.get("S02_Side._Display")
            or field_vals.get("S02_Side")
            or field_vals.get("S02_Part._Display")
            or field_vals.get("S02_Part", "")
        ),
        "แผนก": _clean_jsonform_text(
            field_vals.get("S02_Department._Display")
            or field_vals.get("S02_Department")
            or field_vals.get("S02_Unit._Display")
            or field_vals.get("S02_Unit", "")
        ),
    }

    if is_acting_on_behalf and any(proxy_fields.values()):
        person = dict(proxy_fields)
        for k, req_val in requester_fields.items():
            if not person.get(k) and req_val:
                person[k] = req_val
    else:
        person = dict(requester_fields)
        if proxy_fields.get("เลขที่บัตรประชาชน"):
            person["เลขที่บัตรประชาชน"] = proxy_fields["เลขที่บัตรประชาชน"]

    for k, v in person.items():
        if v:
            record[k] = v

    # Request type (S04_Requestion / name-S04_Requestion)
    req_raw = field_vals.get("S04_Requestion", "")
    if not req_raw:
        for n, lbl, v in checked_items:
            if "S04_Requestion" in n:
                req_raw = v or lbl
                break
    if req_raw:
        rl = req_raw.lower()
        if "reset" in rl:
            record["ประเภทการขอ"] = "ขอ Reset Password"
        elif "username" in rl:
            record["ประเภทการขอ"] = "ขอ Username"
        elif any(k in req_raw for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]):
            record["ประเภทการขอ"] = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
        elif any(k in req_raw for k in ["ยกเลิก", "ลบ"]):
            record["ประเภทการขอ"] = "ขอยกเลิกผู้ใช้"

    # INFRA entitlements
    for key in ("SystemInfra", "ApproveSystemINFRA", "SystemAllApprove"):
        for token in field_vals.get(key, "").split(","):
            _apply_infra_token(record, token.strip())
    for n, lbl, v in checked_items:
        if "SystemInfra" in n or any(
            k in f"{lbl} {v}"
            for k in ("Domain", "E-mail", "Email", "External", "Internet", "VPN")
        ):
            _apply_infra_token(record, f"{lbl} {v}")

    # Additional info + submitter note when acting on behalf
    detail_val = _clean_jsonform_text(field_vals.get("S04_Detail", ""))
    if is_acting_on_behalf:
        sub_name = requester_fields.get("ชื่อผู้ขอ (ภาษาไทย)") or requester_fields.get(
            "ชื่อผู้ขอ (ภาษาอังกฤษ)", ""
        )
        sub_id = requester_fields.get("รหัสพนักงานผู้ขอ", "")
        sub_parts = []
        if sub_name:
            sub_parts.append(sub_name)
        if sub_id:
            sub_parts.append(f"รหัสพนักงาน: {sub_id}")
        if sub_parts:
            submitter_str = (
                f"ยื่นคำขอแทนโดย: {' ('.join(sub_parts)}"
                f"{')' if len(sub_parts) > 1 else ''}"
            )
            if not detail_val:
                detail_val = submitter_str
            elif submitter_str not in detail_val:
                detail_val = f"{detail_val} ({submitter_str})"
    if detail_val:
        record["ข้อมูลเพิ่มเติม"] = detail_val

    # Selected hospitals from checkboxes
    selected_hospitals: list[str] = []
    for n, lbl, _ in checked_items:
        if n.startswith("checkbox-Hospital") and lbl:
            selected_hospitals.append(lbl)
    if selected_hospitals:
        unique_hosps = list(dict.fromkeys(selected_hospitals))
        hosp_str = ", ".join(unique_hosps)
        record["โรงพยาบาล"] = hosp_str
        record["hospital"] = hosp_str
    elif hospital_hint:
        record["โรงพยาบาล"] = hospital_hint
        record["hospital"] = hospital_hint

    return True


def parse_printable_html(
    html_text: str,
    hospital_hint: str = "",
    dom_controls: list[dict[str, Any]] | None = None,
) -> dict[str, str]:
    """
    Extracts request form fields directly from Modal / JsonForm / Printable HTML
    using BeautifulSoup and optional live DOM control states, matching the
    standard 16 columns.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    record: dict[str, str] = {col: "" for col in COLUMNS}
    record["hospital"] = hospital_hint
    record["โรงพยาบาล"] = hospital_hint

    if _extract_jsonform_fields(soup, dom_controls, record, hospital_hint):
        return record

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

    # Merge live DOM control states (JS-set values/checked states not reflected in innerHTML)
    if dom_controls:
        extra_notes: list[str] = []
        for ctrl in dom_controls:
            ctrl_type = (ctrl.get("type") or "").lower()
            tag = (ctrl.get("tag") or "").lower()
            label = (ctrl.get("label") or "").strip()
            name = (ctrl.get("name") or "").strip()
            val = (ctrl.get("value") or "").strip()
            checked = bool(ctrl.get("checked"))
            combined_label = f"{label} {name}".strip()

            if ctrl_type in ("checkbox", "radio"):
                if not checked:
                    continue
                if not record.get("ประเภทการขอ"):
                    if "Username" in combined_label:
                        record["ประเภทการขอ"] = "ขอ Username"
                    elif "Reset" in combined_label:
                        record["ประเภทการขอ"] = "ขอ Reset Password"
                    elif any(
                        k in combined_label for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]
                    ):
                        record["ประเภทการขอ"] = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
                    elif any(k in combined_label for k in ["ยกเลิก", "ลบ"]):
                        record["ประเภทการขอ"] = "ขอยกเลิกผู้ใช้"

                if "AD" in combined_label or "Domain" in combined_label:
                    record["Domain Phyathai (AD)"] = "Y"
                if "Internet" in combined_label:
                    record["Internet"] = "Y"
                if "E-mail" in combined_label or "Email" in combined_label:
                    record["E-mail (มีค่าใช้จ่าย)"] = "Y"
                if "External" in combined_label or "Web" in combined_label:
                    record["External Web App"] = "Y"
                if "VPN" in combined_label:
                    record["VPN (เฉพาะรังสีแพทย์)"] = "Y"
            elif val:
                if not record.get("Ref No") and re.match(
                    r"^[A-Za-z]{3,8}-\d{2}-\d{4,8}$", val
                ):
                    record["Ref No"] = val
                elif not record.get("รหัสพนักงานผู้ขอ") and any(
                    k in combined_label.lower() for k in ["emp", "รหัสพนักงาน"]
                ):
                    if re.match(r"^\d{4,12}$", val):
                        record["รหัสพนักงานผู้ขอ"] = val
                elif not record.get("เลขที่บัตรประชาชน") and any(
                    k in combined_label.lower() for k in ["citizen", "บัตรประชาชน"]
                ):
                    clean_cid = re.sub(r"\D", "", val)
                    if len(clean_cid) == 13:
                        record["เลขที่บัตรประชาชน"] = clean_cid
                elif not record.get("ชื่อผู้ขอ (ภาษาไทย)") and any(
                    k in combined_label
                    for k in ["ภาษาไทย", "ชื่อผู้ขอ", "ชื่อ-นามสกุล", "ชื่อ - นามสกุล"]
                ):
                    if re.search(r"[ก-๙]", val):
                        record["ชื่อผู้ขอ (ภาษาไทย)"] = val
                elif not record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)") and any(
                    k in combined_label.lower()
                    for k in ["english", "ภาษาอังกฤษ", "name - surname", "full name"]
                ):
                    if re.search(r"[A-Za-z]", val):
                        record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] = val
                elif not record.get("ตำแหน่ง") and any(
                    k in combined_label.lower() for k in ["ตำแหน่ง", "position"]
                ):
                    record["ตำแหน่ง"] = val
                elif not record.get("สังกัด") and "สังกัด" in combined_label:
                    record["สังกัด"] = val
                elif not record.get("ฝ่าย") and any(
                    k in combined_label.lower() for k in ["ฝ่าย", "division"]
                ):
                    record["ฝ่าย"] = val
                elif not record.get("แผนก") and any(
                    k in combined_label.lower() for k in ["แผนก", "department"]
                ):
                    record["แผนก"] = val
                elif tag == "textarea" or any(
                    k in combined_label.lower()
                    for k in ["ข้อมูลเพิ่มเติม", "หมายเหตุ", "remark", "note", "detail"]
                ):
                    extra_notes.append(val)

        if extra_notes and not record.get("ข้อมูลเพิ่มเติม"):
            record["ข้อมูลเพิ่มเติม"] = " | ".join(dict.fromkeys(extra_notes))

    if not record.get("ข้อมูลเพิ่มเติม"):
        extra_match = re.search(
            r"(?:ข้อมูลเพิ่มเติม|รายละเอียดเพิ่มเติม|หมายเหตุ)\s*[:.]?\s*([^\n\r]{2,300})",
            text,
        )
        if extra_match:
            record["ข้อมูลเพิ่มเติม"] = extra_match.group(1).strip()

    return record


def _extract_row_data_url(tr) -> str:
    """Extracts the JsonForm detail URL from a table row or its clickable cells."""
    data_url = (tr.get("data-url") or "").strip()
    if data_url:
        return data_url
    el_with_url = tr.find(attrs={"data-url": True})
    if el_with_url:
        return (el_with_url.get("data-url") or "").strip()
    for cell in tr.find_all("td"):
        classes = cell.get("class") or []
        if "not-open-card" in classes:
            continue
        link = cell.find("a", href=True)
        if link:
            href = (link.get("href") or "").strip()
            if href and not href.startswith("#") and not href.startswith("javascript:"):
                return href
    return ""


def _extract_table_rows(
    html_text: str, page_url: str = ""
) -> tuple[list[dict[str, str]], int, str | None]:
    """
    Parses `#table-primary` (or fallback table) rows, total entry count from
    `#table-primary_info`, and optional next-page href from `li#table-primary_next`.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    has_primary = soup.select_one("#table-primary") is not None
    if has_primary:
        tr_list = soup.select("#table-primary tbody tr.form-card")
        if not tr_list:
            tr_list = soup.select("#table-primary tbody tr")
    else:
        tr_list = soup.select("table tbody tr")

    rows: list[dict[str, str]] = []
    for tr in tr_list:
        if tr.select_one(".dataTables_empty") is not None:
            continue
        raw_row_text = tr.get_text("\n", strip=True)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if not row_text or "no data" in row_text.lower() or "ไม่พบข้อมูล" in row_text:
            continue
        rows.append(
            {
                "row_text": row_text,
                "raw_row_text": raw_row_text,
                "data_url": _extract_row_data_url(tr),
            }
        )

    total_rows = 0
    info_el = soup.select_one("#table-primary_info")
    if info_el is not None:
        info_text = info_el.get_text(" ", strip=True)
        total_match = re.search(
            r"จาก\s+(\d[\d,]*)\s+รายการ|of\s+(\d[\d,]*)\s+entries",
            info_text,
            re.I,
        )
        if total_match:
            raw_total = total_match.group(1) or total_match.group(2)
            total_rows = int(raw_total.replace(",", ""))

    if total_rows == 0:
        total_rows = len(rows)
    elif not rows:
        total_rows = 0

    next_page_url: str | None = None
    next_link = soup.select_one("li#table-primary_next:not(.disabled) a[href]")
    if next_link is not None:
        href = (next_link.get("href") or "").strip()
        if href and not href.startswith("#") and not href.startswith("javascript:"):
            next_page_url = urljoin(page_url, href) if page_url else href

    return rows, total_rows, next_page_url


def _extract_card_rows(html_text: str) -> tuple[list[dict[str, str]], str | None]:
    """
    Parses `.form-card` elements returned by `/th/Task/LoadMore`, returning
    `(rows, last_modified)` for cursor-based pagination.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    cards = soup.select(".form-card")
    rows: list[dict[str, str]] = []
    last_modified: str | None = None

    for card in cards:
        raw_row_text = card.get_text("\n", strip=True)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if not row_text:
            continue
        data_url = (card.get("data-url") or "").strip()
        rows.append(
            {
                "row_text": row_text,
                "raw_row_text": raw_row_text,
                "data_url": data_url,
            }
        )
        mod = (card.get("data-modified") or "").strip()
        if mod:
            last_modified = mod

    return rows, last_modified


def _discover_datatables_ajax(
    html_text: str, page_url: str
) -> tuple[str, str, dict[str, str]] | None:
    """
    Inspects inline <script> blocks for DataTables `ajax` configuration
    (`#table-primary` or `.datatablesTableView`), returning
    `(full_ajax_url, http_method, extra_params)` if found.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    scripts = "\n".join(s.get_text() or "" for s in soup.find_all("script"))
    if not scripts:
        return None

    # Locate DataTable initialization (either .datatablesTableView or #table-primary)
    dt_match = re.search(
        r"(?:\.datatablesTableView|#table-primary)[^;]{0,200}\.DataTable\s*\(",
        scripts,
        re.I,
    )
    if dt_match:
        snippet = scripts[dt_match.start() : dt_match.start() + 6000]
    else:
        idx = scripts.find("table-primary")
        snippet = scripts[idx : idx + 6000] if idx != -1 else scripts

    # Match "ajax": { ... } or ajax: { ... } (allowing one level of nested braces like data: function(d) { ... })
    ajax_key = re.search(r"""['"]?ajax['"]?\s*:\s*\{""", snippet, re.I)
    if ajax_key:
        start = ajax_key.end() - 1
        depth = 0
        end = start
        for pos in range(start, min(len(snippet), start + 3000)):
            ch = snippet[pos]
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    end = pos + 1
                    break
        body = snippet[start:end]
        url_m = re.search(r"""['"]?url['"]?\s*:\s*['"]([^'"]+)['"]""", body, re.I)
        if url_m:
            method_m = re.search(
                r"""['"]?(?:type|method)['"]?\s*:\s*['"](GET|POST)['"]""",
                body,
                re.I,
            )
            method = method_m.group(1).upper() if method_m else "GET"

            extra_params: dict[str, str] = {}
            filter_m = re.search(r"""d\.filter\s*=\s*['"]([^'"]+)['"]""", body)
            if filter_m:
                extra_params["filter"] = filter_m.group(1)

            return urljoin(page_url, url_m.group(1).strip()), method, extra_params

    str_match = re.search(
        r"""['"]?ajax['"]?\s*:\s*['"]([^'"]+)['"]""",
        snippet,
        re.I,
    )
    if str_match:
        return urljoin(page_url, str_match.group(1).strip()), "GET", {}

    return None


def _extract_rows_from_datatables_json(
    payload: dict[str, Any],
) -> tuple[list[dict[str, str]], int]:
    """Extracts row dicts and total record count from a DataTables JSON response."""
    raw_items = payload.get("data") or []
    total = int(
        payload.get("recordsFiltered")
        or payload.get("recordsTotal")
        or len(raw_items)
        or 0
    )
    rows: list[dict[str, str]] = []
    for item in raw_items:
        data_url = ""
        text_parts: list[str] = []

        if isinstance(item, dict):
            for key in ("dataUrl", "data_url", "url", "detailUrl", "detail_url"):
                if item.get(key):
                    data_url = str(item[key]).strip()
                    break
            if not data_url and item.get("FormURL") and item.get("FormManagementID"):
                form_url = f"/th{item['FormURL']}".replace("//", "/")
                sep = "&" if "?" in form_url else "?"
                data_url = (
                    f"{form_url}{sep}formManagementID={item['FormManagementID']}"
                    "&isPartial=true"
                )
            dt_attr = item.get("DT_RowAttr")
            if not data_url and isinstance(dt_attr, dict) and dt_attr.get("data-url"):
                data_url = str(dt_attr["data-url"]).strip()
            for v in item.values():
                if isinstance(v, str):
                    if "<" in v and ">" in v:
                        cell_soup = BeautifulSoup(v, "html.parser")
                        if not data_url:
                            el = cell_soup.find(attrs={"data-url": True})
                            if el:
                                data_url = (el.get("data-url") or "").strip()
                            else:
                                a_tag = cell_soup.find("a", href=True)
                                if a_tag:
                                    href = (a_tag.get("href") or "").strip()
                                    if href and not href.startswith("#"):
                                        data_url = href
                        text_parts.append(cell_soup.get_text(" ", strip=True))
                    else:
                        text_parts.append(v.strip())
                elif isinstance(v, (int, float)) and not isinstance(v, bool):
                    text_parts.append(str(v))
        elif isinstance(item, list):
            for cell in item:
                cell_str = str(cell or "")
                if "<" in cell_str and ">" in cell_str:
                    cell_soup = BeautifulSoup(cell_str, "html.parser")
                    if not data_url:
                        el = cell_soup.find(attrs={"data-url": True})
                        if el:
                            data_url = (el.get("data-url") or "").strip()
                        else:
                            a_tag = cell_soup.find("a", href=True)
                            if a_tag:
                                href = (a_tag.get("href") or "").strip()
                                if href and not href.startswith("#"):
                                    data_url = href
                    text_parts.append(cell_soup.get_text(" ", strip=True))
                else:
                    text_parts.append(cell_str.strip())

        raw_row_text = "\n".join(p for p in text_parts if p)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if row_text:
            rows.append(
                {
                    "row_text": row_text,
                    "raw_row_text": raw_row_text,
                    "data_url": data_url,
                }
            )
    return rows, total


def _extract_card_rows(html_text: str) -> tuple[list[dict[str, str]], str | None]:
    """
    Parses `.form-card` elements returned by `/th/Task/LoadMore`, returning
    `(rows, last_modified)` for cursor-based pagination.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    cards = soup.select(".form-card")
    rows: list[dict[str, str]] = []
    last_modified: str | None = None

    for card in cards:
        raw_row_text = card.get_text("\n", strip=True)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if not row_text:
            continue
        data_url = (card.get("data-url") or "").strip()
        rows.append(
            {
                "row_text": row_text,
                "raw_row_text": raw_row_text,
                "data_url": data_url,
            }
        )
        mod = (card.get("data-modified") or "").strip()
        if mod:
            last_modified = mod

    return rows, last_modified


def parse_audit_trails_from_html(html_text: str) -> list[dict[str, Any]]:
    """Extracts Audit Trails table rows from the modal / JsonForm HTML."""
    soup = BeautifulSoup(html_text, "html.parser")
    trails: list[dict[str, Any]] = []

    target_table = None
    # Prefer the exact JsonForm history container if present
    hist_div = soup.find("div", id=re.compile(r"^section-history-JsonForm_"))
    if hist_div:
        target_table = hist_div.find("table")

    # Fallback: locate heading/link mentioning Audit Trails and its associated table
    if not target_table:
        for marker in soup.find_all(["a", "h1", "h2", "h3", "h4", "h5", "div", "span"]):
            txt = marker.get_text(" ", strip=True)
            if re.search(r"\bAudit\s*Trails?\b", txt, re.I):
                panel = marker.find_parent(["div", "section"])
                if panel:
                    tbl = panel.find("table")
                    if tbl:
                        target_table = tbl
                        break
                nxt_tbl = marker.find_next("table")
                if nxt_tbl:
                    target_table = nxt_tbl
                    break

    if not target_table:
        return trails

    headers: list[str] = []
    thead = target_table.find("thead")
    if thead:
        headers = [th.get_text(" ", strip=True) for th in thead.find_all(["th", "td"])]

    tbody = target_table.find("tbody") or target_table
    for _idx, tr in enumerate(tbody.find_all("tr"), start=1):
        td_els = tr.find_all(["td", "th"])
        cells = []
        cell_titles = []
        for cell_el in td_els:
            cells.append(cell_el.get_text(" ", strip=True))
            titled_span = cell_el.find(attrs={"title": True})
            cell_titles.append(
                (titled_span.get("title") or "").strip() if titled_span else ""
            )

        if not cells or all(not c for c in cells):
            continue
        # Skip header row if tbody contains <th>
        if tr.find("th") and not tr.find("td"):
            if not headers:
                headers = cells
            continue

        row_map: dict[str, str] = {}
        for c_idx, val in enumerate(cells):
            key = (
                headers[c_idx]
                if c_idx < len(headers) and headers[c_idx]
                else f"col_{c_idx + 1}"
            )
            row_map[key] = val

        action_by = ""
        action = ""
        status = ""
        comment = ""
        action_at = ""

        for c_idx, (k, v) in enumerate(row_map.items()):
            kl = k.lower()
            # Check timestamp headers BEFORE "กระทำ" because "วันที่กระทำ" contains "กระทำ",
            # and match "at"/"by" as whole words so substrings like "status" never match "at".
            if not action_at and (
                any(
                    w in kl
                    for w in ["วันที่", "date", "time", "เวลา", "created_at", "action_at"]
                )
                or bool(re.search(r"\bat\b", kl))
            ):
                action_at = cell_titles[c_idx] or v
            elif not action_by and (
                any(w in kl for w in ["user", "actor", "ผู้ดำเนินการ", "ชื่อ", "พนักงาน"])
                or bool(re.search(r"\bby\b", kl))
            ):
                action_by = v
            elif (
                not status
                and "สถานะล่าสุด" not in kl
                and any(w in kl for w in ["status", "state", "สถานะ", "result"])
            ):
                status = v
            elif not action and any(
                w in kl
                for w in ["action", "activity", "การดำเนินการ", "กระทำ", "ขั้นตอน", "step"]
            ):
                action = v
            elif not comment and any(
                w in kl
                for w in [
                    "comment",
                    "remark",
                    "note",
                    "หมายเหตุ",
                    "รายละเอียด",
                    "สถานะล่าสุด",
                ]
            ):
                comment = v

        # Positional fallback if headers weren't descriptive
        if not any([action_by, action, status, action_at]) and cells:
            action = cells[0] if len(cells) > 0 else ""
            action_by = cells[1] if len(cells) > 1 else ""
            status = cells[2] if len(cells) > 2 else ""
            action_at = cells[3] if len(cells) > 3 else ""
            comment = cells[4] if len(cells) > 4 else ""

        trails.append(
            {
                "seq": len(trails) + 1,
                "action_by": action_by,
                "action": action,
                "status": status,
                "comment": comment,
                "action_at": action_at,
                "raw_data": row_map,
            }
        )

    return trails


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
