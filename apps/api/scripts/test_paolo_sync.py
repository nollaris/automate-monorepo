"""
CLI Test Script for Paolo Automate Synchronization.
Usage:
    python apps/api/scripts/test_paolo_sync.py
    python apps/api/scripts/test_paolo_sync.py --username YOUR_EMP_ID --password YOUR_PASS --scope paolo
"""

import argparse
import asyncio
import getpass
import json
import os
import sys
from urllib.parse import urljoin

# Add apps/api to path so imports work
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, API_DIR)

from app.config import load_env  # noqa: E402
from app.services.automate_sync_service import (  # noqa: E402
    HOSPITAL_SCOPES,
    AutomateSession,
    AutomateSyncService,
    _discover_datatables_ajax,
    _extract_card_rows,
    _extract_rows_from_datatables_json,
    _extract_table_rows,
    parse_audit_trails_from_html,
    parse_printable_html,
)


def run_probe(username: str, password: str, scope: str) -> None:
    """Read-only HTTP probe against the live portal without writing to PostgreSQL."""
    session = AutomateSession(username=username, password=password)
    try:
        ok, msg = session.login()
        print(f"Login: ok={ok} ({msg})")
        if not ok:
            sys.exit(1)

        targets = HOSPITAL_SCOPES.get(scope, HOSPITAL_SCOPES["paolo"])["targets"]
        for hosp_name, target_url in targets:
            print(f"\n--- Probing {hosp_name}: {target_url} ---")
            res = session.fetch_html(target_url)
            print(f"HTTP {res.status_code} | final URL: {res.url}")
            print(f"Cloudflare blocked: {AutomateSyncService._is_blocked(res)}")

            rows, total_rows, next_url = _extract_table_rows(res.text, str(res.url))
            ajax_info = _discover_datatables_ajax(res.text, str(res.url))
            print(
                f"HTML rows: {len(rows)} | total_rows: {total_rows} | next_url: {next_url}"
            )
            print(f"DataTables AJAX detected: {ajax_info}")

            if not rows and ajax_info is None:
                from bs4 import BeautifulSoup

                probe_soup = BeautifulSoup(res.text, "html.parser")
                title_txt = (
                    probe_soup.title.get_text(" ", strip=True)
                    if probe_soup.title
                    else "(no title)"
                )
                tbl = probe_soup.select_one("#table-primary")
                print(
                    f"Page title: {title_txt} | #table-primary present: {tbl is not None}"
                )
                script_srcs = [
                    s.get("src")
                    for s in probe_soup.find_all("script", src=True)
                    if any(
                        k in (s.get("src") or "").lower()
                        for k in ("task", "mytask", "datatable", "app", "site")
                    )
                ]
                if script_srcs:
                    print(f"Relevant <script src>: {script_srcs}")
                for s in probe_soup.find_all("script"):
                    txt = s.get_text() or ""
                    if any(
                        k in txt.lower()
                        for k in ("table-primary", "datatable", "ajax", "mytask")
                    ):
                        lines = [
                            ln.strip()
                            for ln in txt.splitlines()
                            if any(
                                k in ln.lower()
                                for k in (
                                    "table-primary",
                                    "datatable",
                                    "ajax",
                                    "url",
                                    "mytask",
                                    "data-url",
                                )
                            )
                        ]
                        if lines:
                            print("Inline script hints:")
                            for ln in lines[:20]:
                                print(f"  {ln[:160]}")

            if not rows and ajax_info is not None:
                ajax_url, ajax_method, ajax_extra = ajax_info
                params = {"draw": "1", "start": "0", "length": "10", **ajax_extra}
                ajax_res = session.fetch_html(
                    ajax_url,
                    referer=target_url,
                    is_ajax=True,
                    method=ajax_method,
                    data=params if ajax_method == "POST" else None,
                    params=params if ajax_method == "GET" else None,
                )
                print(f"AJAX HTTP {ajax_res.status_code}")
                if ajax_res.status_code >= 400:
                    print(f"AJAX error body[:400]: {ajax_res.text[:400]!r}")
                    alt_method = "GET" if ajax_method == "POST" else "POST"
                    print(f"Trying fallback {alt_method}...")
                    alt_res = session.fetch_html(
                        ajax_url,
                        referer=target_url,
                        is_ajax=True,
                        method=alt_method,
                        data=params if alt_method == "POST" else None,
                        params=params if alt_method == "GET" else None,
                    )
                    print(f"Fallback {alt_method} HTTP {alt_res.status_code}")
                    if alt_res.status_code < 400:
                        ajax_res = alt_res
                if ajax_res.status_code < 400:
                    try:
                        rows, total_rows = _extract_rows_from_datatables_json(
                            ajax_res.json()
                        )
                        print(f"AJAX JSON rows: {len(rows)} | total_rows: {total_rows}")
                    except Exception as je:
                        print(f"AJAX JSON parse failed: {je}")

            if not rows:
                lm_url = urljoin(target_url, "LoadMore")
                lm_res = session.fetch_html(
                    lm_url,
                    referer=target_url,
                    is_ajax=True,
                    params={
                        "filter": "MyTask",
                        "count": "20",
                        "keyword": "",
                        "formSearchStatus": "",
                        "modified": "2100-01-01T00:00:00",
                    },
                )
                print(
                    f"LoadMore HTTP {lm_res.status_code} | length: {len(lm_res.text)}"
                )
                if lm_res.status_code < 400 and lm_res.text.strip():
                    rows, last_mod = _extract_card_rows(lm_res.text)
                    total_rows = len(rows)
                    print(
                        f"LoadMore cards: {len(rows)} | next modified cursor: {last_mod}"
                    )

            sample = next((r for r in rows if r.get("data_url")), None)
            if sample:
                detail_url = urljoin(target_url, sample["data_url"])
                print(f"\nFetching sample data-url: {detail_url}")
                detail_res = session.fetch_html(
                    detail_url, referer=target_url, is_ajax=True
                )
                print(
                    f"Detail HTTP {detail_res.status_code} | length: {len(detail_res.text)} chars"
                )
                record = parse_printable_html(detail_res.text, hospital_hint=hosp_name)
                trails = parse_audit_trails_from_html(detail_res.text)
                non_empty = {k: v for k, v in record.items() if v}
                print(
                    f"Parsed fields ({len(non_empty)}): "
                    f"{json.dumps(non_empty, ensure_ascii=False, indent=2)}"
                )
                print(f"Audit trails count: {len(trails)}")
                if len(non_empty) <= 2 and "<script" in detail_res.text.lower():
                    print(
                        "[!] Warning: Few fields extracted and <script> tags present; "
                        "form values may be hydrated by client-side JS."
                    )
            else:
                print("No row with data-url found to probe.")
    finally:
        session.close()


async def main():
    load_env()
    parser = argparse.ArgumentParser(description="Test Paolo Automate Portal Sync")
    parser.add_argument("--username", "-u", default="", help="Username / Employee ID")
    parser.add_argument("--password", "-p", default="", help="Password")
    parser.add_argument(
        "--scope",
        "-s",
        default="all",
        choices=["all", "phyathai", "paolo"],
        help="Hospital scope (all, phyathai, paolo)",
    )
    parser.add_argument(
        "--probe",
        action="store_true",
        help="Read-only HTTP probe: inspect MyTask table and 1 sample data-url without DB writes",
    )
    args = parser.parse_args()

    username = args.username or os.getenv("TEST_SYNC_USERNAME", "").strip()
    password = args.password or os.getenv("TEST_SYNC_PASSWORD", "").strip()

    print("=" * 60)
    print(" 🏥 Paolo Automate Sync - CLI Test Runner")
    print("=" * 60)
    print(
        f"Hospital Scope: {HOSPITAL_SCOPES.get(args.scope, {}).get('name', args.scope)}"
    )

    if not username:
        username = input("Enter Username / Employee ID: ").strip()
    if not password:
        password = getpass.getpass("Enter Password: ").strip()

    if not username or not password:
        print("[!] Error: Username and password are required.")
        sys.exit(1)

    if args.probe:
        run_probe(username, password, args.scope)
        return

    print("\nStarting synchronization pipeline...\n")

    service = AutomateSyncService(
        username=username,
        password=password,
        hospital_scope=args.scope,
    )

    async for event in service.run_sync_stream():
        step = event.get("step")
        progress = event.get("progress", 0)
        message = event.get("message", "")

        prefix = f"[{progress:3d}%] [{step}]"
        if step == "error":
            print(f"\033[91m{prefix} {message}\033[0m")
        elif step in ("completed", "item_success", "auth_success"):
            print(f"\033[92m{prefix} {message}\033[0m")
        else:
            print(f"{prefix} {message}")

    print("\n" + "=" * 60)
    print(" Sync test finished.")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
