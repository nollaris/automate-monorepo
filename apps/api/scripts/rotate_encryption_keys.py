"""Idempotent script to re-encrypt stored secrets between SECRET_KEY and dedicated keys."""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import re

from cryptography.fernet import InvalidToken
from sqlalchemy import text

from app.core.config import get_settings
from app.db.engine import dispose_engines, get_session_context
from app.db.security import (
    _get_citizen_id_fernet,
    _get_portal_secret_fernet,
    _resolve_pepper_bytes,
)


async def rotate_keys(*, rollback: bool = False) -> tuple[int, int]:
    settings = get_settings()
    target_portal = (
        settings.SECRET_KEY
        if rollback
        else (settings.PORTAL_SECRET_KEY.strip() or settings.SECRET_KEY)
    )
    target_cid = (
        settings.SECRET_KEY
        if rollback
        else (settings.CITIZEN_ID_KEY.strip() or settings.SECRET_KEY)
    )

    portal_src = (
        (settings.PORTAL_SECRET_KEY.strip() or settings.SECRET_KEY)
        if rollback
        else settings.SECRET_KEY
    )
    cid_src = (
        (settings.CITIZEN_ID_KEY.strip() or settings.SECRET_KEY)
        if rollback
        else settings.SECRET_KEY
    )

    portal_updated = 0
    cid_updated = 0
    try:
        async with get_session_context() as session:
            portal_rows = (
                (
                    await session.execute(
                        text(
                            "SELECT id, portal_password_enc FROM public.auto_sync_settings WHERE portal_password_enc IS NOT NULL"
                        )
                    )
                )
                .mappings()
                .all()
            )
            for row in portal_rows:
                enc = row["portal_password_enc"]
                try:
                    plain = (
                        _get_portal_secret_fernet(portal_src)
                        .decrypt(enc.encode("utf-8"))
                        .decode("utf-8")
                    )
                except InvalidToken:
                    continue
                new_enc = (
                    _get_portal_secret_fernet(target_portal)
                    .encrypt(plain.encode("utf-8"))
                    .decode("utf-8")
                )
                await session.execute(
                    text(
                        "UPDATE public.auto_sync_settings SET portal_password_enc = :enc WHERE id = :id"
                    ),
                    {"enc": new_enc, "id": row["id"]},
                )
                portal_updated += 1

            cid_rows = (
                (
                    await session.execute(
                        text(
                            "SELECT ref_no, citizen_id FROM public.user_requests WHERE citizen_id IS NOT NULL AND citizen_id LIKE 'gAAAAA%'"
                        )
                    )
                )
                .mappings()
                .all()
            )
            for row in cid_rows:
                enc = row["citizen_id"]
                try:
                    plain = (
                        _get_citizen_id_fernet(cid_src)
                        .decrypt(enc.encode("utf-8"))
                        .decode("utf-8")
                    )
                except InvalidToken:
                    continue
                new_enc = (
                    _get_citizen_id_fernet(target_cid)
                    .encrypt(plain.encode("utf-8"))
                    .decode("utf-8")
                )
                digits = re.sub(r"\D", "", plain)
                new_hash = (
                    hmac.new(
                        _resolve_pepper_bytes(target_cid),
                        digits.encode("utf-8"),
                        hashlib.sha256,
                    ).hexdigest()
                    if digits
                    else None
                )
                await session.execute(
                    text(
                        """
                        UPDATE public.user_requests
                        SET citizen_id = :enc,
                            citizen_id_hash = COALESCE(:new_hash, citizen_id_hash)
                        WHERE ref_no = :ref_no
                        """
                    ),
                    {"enc": new_enc, "new_hash": new_hash, "ref_no": row["ref_no"]},
                )
                cid_updated += 1
            await session.commit()
    finally:
        await dispose_engines()
    return portal_updated, cid_updated


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Rotate or rollback Fernet encryption keys."
    )
    parser.add_argument(
        "--rollback", action="store_true", help="Re-encrypt back to SECRET_KEY."
    )
    args = parser.parse_args()
    p_cnt, c_cnt = asyncio.run(rotate_keys(rollback=args.rollback))
    print(f"Rotated portal_password_enc={p_cnt}, citizen_id={c_cnt}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
