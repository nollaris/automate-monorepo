"""Standalone database schema initialization CLI (`python -m app.db.migrate`)."""

import asyncio

from .. import database as db
from .engine import dispose_engines


async def _run() -> int:
    try:
        await db.init_db()
        print("Database schema initialized successfully.")
        return 0
    finally:
        await dispose_engines()


def main() -> int:
    return asyncio.run(_run())


if __name__ == "__main__":
    raise SystemExit(main())
