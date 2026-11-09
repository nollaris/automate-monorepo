"""
CLI Test Script for Paolo Automate Synchronization.
Usage:
    python apps/api/scripts/test_paolo_sync.py
    python apps/api/scripts/test_paolo_sync.py --username YOUR_EMP_ID --password YOUR_PASS --scope paolo
"""

import argparse
import asyncio
import getpass
import os
import sys

# Add apps/api to path so imports work
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, API_DIR)

from app.config import PAOLO_PASSWORD, PAOLO_USERNAME, load_env  # noqa: E402
from app.services.paolo_sync_service import (  # noqa: E402
    HOSPITAL_SCOPES,
    PaoloSyncService,
)


async def main():
    load_env()
    parser = argparse.ArgumentParser(description="Test Paolo Automate Portal Sync")
    parser.add_argument("--username", "-u", default="", help="Username / Employee ID")
    parser.add_argument("--password", "-p", default="", help="Password")
    parser.add_argument(
        "--scope",
        "-s",
        default="all",
        choices=["all", "phyathai", "paolo", "prasit"],
        help="Hospital scope (all, phyathai, paolo, prasit)",
    )
    parser.add_argument(
        "--headed",
        action="store_true",
        help="Open Chromium in visible/headed mode to visually observe clicks and modals",
    )
    args = parser.parse_args()

    username = args.username or PAOLO_USERNAME or os.environ.get("PAOLO_USERNAME", "")
    password = args.password or PAOLO_PASSWORD or os.environ.get("PAOLO_PASSWORD", "")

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

    print("\nStarting synchronization pipeline...\n")

    service = PaoloSyncService(
        username=username,
        password=password,
        hospital_scope=args.scope,
        headless=not args.headed,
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
