"""Standalone database schema migration CLI (`python -m app.db.migrate`)."""

from .. import database as db


def main() -> int:
    db.init_db()
    print("Database schema initialized successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
