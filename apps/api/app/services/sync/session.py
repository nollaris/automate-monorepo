"""HTTP OIDC session manager for Automate portals."""

import logging
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from ...config import PAOLO_AUTH_URL, PAOLO_BASE_URL
from .models import DEFAULT_USER_AGENT

logger = logging.getLogger("automate_sync_service")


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
                "กรุณากรอก Username และรหัสผ่านของ Portal",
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
                return False, "ไม่พบฟอร์มเข้าสู่ระบบของ Portal"

            token_input = soup.find("input", {"name": "__RequestVerificationToken"})
            return_url_input = soup.find("input", {"name": "ReturnUrl"})
            if not token_input:
                return (
                    False,
                    "ไม่สามารถอ่านโทเคนยืนยันจากหน้าเข้าสู่ระบบได้",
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
                return False, "Username หรือรหัสผ่านของ Portal ไม่ถูกต้อง"

            if not oidc_completed:
                post_soup = BeautifulSoup(login_res.text, "html.parser")
                err_el = post_soup.select_one(
                    ".validation-summary-errors, .alert-danger"
                )
                err_text = err_el.get_text(" ", strip=True) if err_el else ""
                if err_text:
                    return (
                        False,
                        f"Username หรือรหัสผ่านของ Portal ไม่ถูกต้อง ({err_text})",
                    )
                if self._is_login_response(login_res):
                    return (
                        False,
                        "Username หรือรหัสผ่านของ Portal ไม่ถูกต้อง",
                    )

            self.is_authenticated = True
            return True, "Login successful"

        except Exception as e:
            logger.exception("Error during Paolo login")
            return False, f"เข้าสู่ระบบ Portal ไม่สำเร็จ: {str(e)}"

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
                raise RuntimeError(f"เข้าสู่ระบบ Portal ไม่สำเร็จ ({url}): {msg}")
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
