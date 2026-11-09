"""
Paolo Automate Sync Service: Connects to https://automate.paolohospital.com/ via OIDC SSO,
navigates the request tables for Phyathai / Paolo / Prasit Patana,
renders or scrapes the Printable HTML forms, and saves records into the SQLite database.
"""

import logging
import os
import re
import tempfile
from collections.abc import AsyncGenerator
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from ..config import (
    PAOLO_AUTH_URL,
    PAOLO_BASE_URL,
    PAOLO_PASSWORD,
    PAOLO_USERNAME,
)
from ..database import save_or_update_batch
from ..form_parser import COLUMNS, parse_form_pdf

logger = logging.getLogger("paolo_sync_service")

# Mapping of hospital scope keys to display names and search keywords
HOSPITAL_SCOPES = {
    "all": {"name": "ทั้งหมด (All)", "keywords": ["พญาไท", "เปาโล", "ประสิทธิพัฒนา"]},
    "phyathai": {"name": "พญาไท", "keywords": ["พญาไท", "phyathai"]},
    "paolo": {"name": "เปาโล", "keywords": ["เปาโล", "paolo"]},
    "prasit": {"name": "ประสิทธิพัฒนา", "keywords": ["ประสิทธิพัฒนา", "prasit", "pph"]},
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
        self.client = httpx.AsyncClient(
            follow_redirects=True,
            timeout=30.0,
            headers={
                "User-Agent": DEFAULT_USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7",
            },
        )
        self.is_authenticated = False
        self.cookies_dict: dict[str, str] = {}

    async def aclose(self):
        await self.client.aclose()

    async def login(self) -> tuple[bool, str]:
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
            init_res = await self.client.get(self.base_url)

            # Check if redirected to auth login page
            current_url = str(init_res.url)
            logger.info("Redirected to: %s", current_url)

            soup = BeautifulSoup(init_res.text, "html.parser")
            login_form = soup.find("form")
            if not login_form:
                # Might already be authenticated
                if "btnlogin" not in init_res.text and "Password" not in init_res.text:
                    self.is_authenticated = True
                    self.cookies_dict = {k: v for k, v in self.client.cookies.items()}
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

            # Post URL is either form action or current_url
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

            login_res = await self.client.post(
                post_url,
                data=login_payload,
                headers={"Referer": current_url, "Origin": self.auth_url},
            )

            # Check if IdentityServer returned OIDC form_post
            # Typically contains <form method="post" action="...signin-oidc">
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

                oidc_res = await self.client.post(oidc_action, data=oidc_data)
                logger.info(
                    "OIDC callback status: %s (final url: %s)",
                    oidc_res.status_code,
                    oidc_res.url,
                )

            # Check if login succeeded (no longer on login page and contains session cookie)
            cookies = dict(self.client.cookies)
            self.cookies_dict = cookies

            # If the response still contains username/password inputs and error message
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

    async def fetch_page(self, url: str) -> httpx.Response:
        """Fetches a page using the authenticated session."""
        full_url = url if url.startswith("http") else urljoin(self.base_url, url)
        return await self.client.get(full_url)


def parse_printable_html(html_text: str, hospital_hint: str = "") -> dict[str, str]:
    """
    Fallback extractor: Extracts request form fields directly from Printable HTML
    using BeautifulSoup, matching the standard 16 columns.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    record: dict[str, str] = {col: "" for col in COLUMNS}
    record["hospital"] = hospital_hint

    text = soup.get_text(separator="\n")

    # Ref No pattern: e.g. ITUPTP-26-00499 or similar
    ref_match = re.search(
        r"(?:Ref\s*No\.?|เลขที่(?:อ้างอิง)?)\s*[:.]?\s*([A-Za-z0-9_-]{5,30})", text, re.I
    )
    if ref_match:
        record["Ref No"] = ref_match.group(1).strip()
    else:
        # Search specifically in table cells
        for td in soup.find_all(["td", "th", "span", "div"]):
            val = td.get_text(strip=True)
            if re.match(r"^[A-Za-z]{3,8}-\d{2}-\d{4,8}$", val):
                record["Ref No"] = val
                break

    # Employee ID: 6-10 digits
    emp_match = re.search(
        r"(?:รหัสพนักงาน|Emp(?:\.|loyee)?\s*ID)\s*[:.]?\s*(\d{4,12})", text, re.I
    )
    if emp_match:
        record["รหัสพนักงานผู้ขอ"] = emp_match.group(1).strip()

    # Thai Name
    th_name_match = re.search(
        r"(?:ชื่อ-นามสกุล|ชื่อผู้ขอ)\s*(?:\(ภาษาไทย\))?\s*[:.]?\s*([ก-๙]{2,}\s+[ก-๙]{2,})",
        text,
    )
    if th_name_match:
        record["ชื่อผู้ขอ (ภาษาไทย)"] = th_name_match.group(1).strip()

    # English Name
    en_name_match = re.search(
        r"(?:Name-Surname|ชื่อผู้ขอ\s*\(ภาษาอังกฤษ\))\s*[:.]?\s*([A-Za-z]{2,}\s+[A-Za-z]{2,})",
        text,
        re.I,
    )
    if en_name_match:
        record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] = en_name_match.group(1).strip()

    # Citizen ID: 13 digits
    cid_match = re.search(
        r"(?:เลขที่บัตรประชาชน|Citizen\s*ID)\s*[:.]?\s*(\d{13}|\d-\d{4}-\d{5}-\d{2}-\d)",
        text,
        re.I,
    )
    if cid_match:
        record["เลขที่บัตรประชาชน"] = cid_match.group(1).replace("-", "").strip()

    # Department / Division / Affiliation
    dept_match = re.search(r"แผนก\s*[:.]?\s*([^\n\r,]+)", text)
    if dept_match:
        record["แผนก"] = dept_match.group(1).strip()

    div_match = re.search(r"ฝ่าย\s*[:.]?\s*([^\n\r,]+)", text)
    if div_match:
        record["ฝ่าย"] = div_match.group(1).strip()

    affil_match = re.search(r"สังกัด\s*[:.]?\s*([^\n\r,]+)", text)
    if affil_match:
        record["สังกัด"] = affil_match.group(1).strip()

    pos_match = re.search(r"ตำแหน่ง\s*[:.]?\s*([^\n\r,]+)", text)
    if pos_match:
        record["ตำแหน่ง"] = pos_match.group(1).strip()

    # Checkboxes / Request options
    # Check if AD, Internet, Email, VPN are checked in HTML checkboxes or text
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


async def render_html_to_pdf_playwright(
    url_or_html: str,
    cookies: dict[str, str] | None = None,
    output_pdf_path: str = "",
) -> bool:
    """
    Renders the printable HTML view to a high-fidelity PDF using Playwright (Chromium Headless).
    """
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        logger.warning("Playwright is not installed. Falling back to HTML parsing.")
        return False

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=[
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                ],
            )
            context = await browser.new_context()

            # Inject session cookies if provided
            if cookies:
                cookie_list = []
                for k, v in cookies.items():
                    cookie_list.append(
                        {
                            "name": k,
                            "value": v,
                            "domain": urlparse(PAOLO_BASE_URL).hostname
                            or "automate.paolohospital.com",
                            "path": "/",
                        }
                    )
                try:
                    await context.add_cookies(cookie_list)
                except Exception as e:
                    logger.debug("Could not add cookies to Playwright context: %s", e)

            page = await context.new_page()

            if url_or_html.startswith("http://") or url_or_html.startswith("https://"):
                await page.goto(url_or_html, wait_until="networkidle", timeout=20000)
            else:
                await page.set_content(url_or_html, wait_until="networkidle")

            # Emulate screen or print media
            await page.emulate_media(media="print")
            await page.pdf(
                path=output_pdf_path,
                format="A4",
                print_background=True,
                margin={
                    "top": "10mm",
                    "bottom": "10mm",
                    "left": "10mm",
                    "right": "10mm",
                },
            )
            await browser.close()
            return True
    except Exception as e:
        logger.warning(
            "Playwright rendering failed (%s). Falling back to HTML parsing.", e
        )
        return False


class PaoloSyncService:
    """Orchestrates syncing requests from automate.paolohospital.com into SQLite."""

    def __init__(
        self,
        username: str | None = None,
        password: str | None = None,
        hospital_scope: str = "all",
    ):
        self.username = username
        self.password = password
        self.hospital_scope = hospital_scope.lower()
        self.session = PaoloSession(username=self.username, password=self.password)

    async def run_sync_stream(self) -> AsyncGenerator[dict[str, Any], None]:
        """
        Asynchronous generator that executes the complete sync pipeline and yields SSE status dicts:
        {
            "step": str,
            "progress": int (0-100),
            "message": str,
            "data": Any
        }
        """
        try:
            # 1. Authentication
            yield {
                "step": "auth",
                "progress": 5,
                "message": "กำลังเชื่อมต่อไปยัง Paolo Automate & ยืนยันตัวตน SSO...",
            }

            logged_in, auth_msg = await self.session.login()
            if not logged_in:
                yield {
                    "step": "error",
                    "progress": 0,
                    "message": f"เข้าสู่ระบบไม่สำเร็จ: {auth_msg}",
                    "error": auth_msg,
                }
                return

            yield {
                "step": "auth_success",
                "progress": 20,
                "message": "ยืนยันตัวตนสำเร็จ กำลังเข้าถึงหน้าตารางคำขอ...",
            }

            # 2. Scrape requests table based on selected hospital scope
            scope_info = HOSPITAL_SCOPES.get(
                self.hospital_scope, HOSPITAL_SCOPES["all"]
            )
            hospital_name = scope_info["name"]

            yield {
                "step": "fetching_table",
                "progress": 30,
                "message": f"กำลังดึงรายการตารางคำขอสำหรับ: {hospital_name}...",
            }

            # Fetch main table page
            main_res = await self.session.fetch_page(self.session.base_url)
            main_soup = BeautifulSoup(main_res.text, "html.parser")

            # Look for print links or row actions
            # Typical patterns:
            # <a href="/Requests/Print/123"> หรือ onclick="printForm(123)" หรือปุ่ม class="btn-print"
            discovered_items: list[dict[str, str]] = []

            # 1. Search for links containing Print or report
            for a in main_soup.find_all("a", href=True):
                href = a["href"]
                text = a.get_text(strip=True).lower()
                if (
                    "print" in href.lower()
                    or "print" in text
                    or "พิมพ์" in text
                    or "report" in href.lower()
                ):
                    # Resolve full link
                    full_print_url = urljoin(self.session.base_url, href)
                    discovered_items.append(
                        {
                            "print_url": full_print_url,
                            "ref_hint": text,
                            "hospital": hospital_name,
                        }
                    )

            # 2. Search for table rows with data attributes or buttons
            if not discovered_items:
                for tr in main_soup.find_all("tr"):
                    print_btn = tr.find(
                        lambda el: (
                            el.name in ("a", "button")
                            and (
                                "print" in el.get_text(strip=True).lower()
                                or "พิมพ์" in el.get_text(strip=True)
                            )
                        )
                    )
                    if print_btn:
                        onclick = print_btn.get("onclick", "")
                        match = re.search(
                            r"['\"]([^'\"]*(?:print|report|request)[^'\"]*)['\"]",
                            onclick,
                            re.I,
                        )
                        if match:
                            full_url = urljoin(self.session.base_url, match.group(1))
                            discovered_items.append(
                                {
                                    "print_url": full_url,
                                    "ref_hint": tr.get_text(strip=True)[:30],
                                    "hospital": hospital_name,
                                }
                            )

            total_discovered = len(discovered_items)
            logger.info("Discovered %d print items from table", total_discovered)

            if total_discovered == 0:
                # If no items found on the default landing page, check if the table itself contains rows
                # or if the page requires specific tab URL
                yield {
                    "step": "discovered",
                    "progress": 40,
                    "message": "เชื่อมต่อตารางสำเร็จ (ไม่พบรายการคำขอใหม่ที่ต้องดาวน์โหลดในขณะนี้)",
                    "data": {"total": 0, "processed": 0},
                }
                yield {
                    "step": "completed",
                    "progress": 100,
                    "message": "กระบวนการเสร็จสมบูรณ์: ไม่พบคำขอใหม่ในระบบ",
                    "data": {"saved_count": 0, "total": 0},
                }
                return

            yield {
                "step": "discovered",
                "progress": 40,
                "message": f"พบรายการคำขอที่พร้อมพิมพ์ {total_discovered} รายการ กำลังเริ่มดึงข้อมูล...",
                "data": {"total": total_discovered},
            }

            # 3. Process each discovered item
            parsed_records: list[dict[str, Any]] = []
            saved_total = 0

            with tempfile.TemporaryDirectory() as tmpdir:
                for idx, item in enumerate(discovered_items):
                    current_num = idx + 1
                    pct = 40 + int((current_num / total_discovered) * 50)
                    print_url = item["print_url"]

                    yield {
                        "step": "processing_item",
                        "progress": pct,
                        "message": f"กำลังประมวลผลรายการที่ {current_num}/{total_discovered}...",
                        "data": {
                            "current": current_num,
                            "total": total_discovered,
                            "url": print_url,
                        },
                    }

                    # Fetch the print HTML content
                    try:
                        print_res = await self.session.fetch_page(print_url)
                        html_text = print_res.text

                        # Temporary PDF path
                        tmp_pdf = os.path.join(tmpdir, f"request_{current_num}.pdf")

                        # Attempt Playwright PDF render first
                        rendered_pdf = await render_html_to_pdf_playwright(
                            url_or_html=html_text,
                            cookies=self.session.cookies_dict,
                            output_pdf_path=tmp_pdf,
                        )

                        record: dict[str, Any] = {}
                        if rendered_pdf and os.path.exists(tmp_pdf):
                            # Parse using form_parser.py
                            record = parse_form_pdf(tmp_pdf)
                            # Remove temp PDF immediately
                            try:
                                os.remove(tmp_pdf)
                            except Exception:
                                pass

                        # Fallback to BeautifulSoup HTML scraping if PDF parse returned empty or failed
                        if not record.get("Ref No") and not record.get(
                            "ชื่อผู้ขอ (ภาษาไทย)"
                        ):
                            record = parse_printable_html(
                                html_text, hospital_hint=hospital_name
                            )

                        if (
                            record.get("Ref No")
                            or record.get("ชื่อผู้ขอ (ภาษาไทย)")
                            or record.get("รหัสพนักงานผู้ขอ")
                        ):
                            record["hospital"] = hospital_name
                            parsed_records.append(record)

                            yield {
                                "step": "item_success",
                                "progress": pct,
                                "message": f"อ่านข้อมูลสำเร็จ: {record.get('Ref No') or record.get('ชื่อผู้ขอ (ภาษาไทย)')}",
                                "data": {"record": record},
                            }
                    except Exception as item_err:
                        logger.warning(
                            "Error processing item %s: %s", print_url, item_err
                        )
                        yield {
                            "step": "item_warning",
                            "progress": pct,
                            "message": f"ข้ามรายการที่ {current_num} เนื่องจากเกิดข้อผิดพลาด: {str(item_err)}",
                        }

            # 4. Save to Database
            if parsed_records:
                yield {
                    "step": "saving_db",
                    "progress": 95,
                    "message": f"กำลังบันทึกข้อมูล {len(parsed_records)} รายการลงในฐานข้อมูล...",
                }
                saved_total = save_or_update_batch(parsed_records)

            yield {
                "step": "completed",
                "progress": 100,
                "message": f"กระบวนการเสร็จสมบูรณ์! บันทึก/อัปเดตข้อมูลสำเร็จทั้งหมด {saved_total} รายการ",
                "data": {
                    "saved_count": saved_total,
                    "total_discovered": total_discovered,
                    "hospital": hospital_name,
                },
            }

        except Exception as e:
            logger.exception("Unexpected error in sync pipeline")
            yield {
                "step": "error",
                "progress": 0,
                "message": f"เกิดข้อผิดพลาดในระบบ: {str(e)}",
                "error": str(e),
            }
        finally:
            await self.session.aclose()
