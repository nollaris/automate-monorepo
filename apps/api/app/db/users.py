"""User CRUD, hospital mappings, and password operations via SQLAlchemy 2.0 Async."""

from __future__ import annotations

import logging
import secrets
from typing import Any

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from werkzeug.security import generate_password_hash

from .. import config
from ..core.config import get_settings
from ..core.exceptions import ValidationError
from .common import _clean_text
from .engine import ensure_db_initialized, get_session_context, normalize_row
from .models.master import Hospital, SystemUser, UserHospital


async def seed_initial_admin(
    admin_username: str | None = None,
    admin_password: str | None = None,
    dsn: str | None = None,
) -> None:
    """Seeds default Admin from settings if system_users table has no admin."""
    config.load_env()
    uname = (admin_username or config.ADMIN_USERNAME).strip().lower()
    pword = (
        admin_password
        if admin_password is not None
        else (get_settings().ADMIN_PASSWORD or config.ADMIN_PASSWORD)
    )

    async with get_session_context(dsn) as s:
        existing = (
            await s.execute(select(SystemUser.id).where(SystemUser.username == uname))
        ).scalar_one_or_none()
        if existing is not None:
            return

        any_admin = (
            await s.execute(
                select(SystemUser.id).where(SystemUser.role == "admin").limit(1)
            )
        ).scalar_one_or_none()
        if any_admin is not None:
            return

        generated_password = False
        effective_password = pword.strip() if pword else ""
        if not effective_password:
            effective_password = secrets.token_urlsafe(12)
            generated_password = True
        pwd_hash = generate_password_hash(effective_password)
        s.add(
            SystemUser(
                username=uname,
                password_hash=pwd_hash,
                full_name="Administrator (Default)",
                role="admin",
                must_change_password=True,
                is_active=True,
            )
        )
        await s.commit()

        if generated_password:
            banner = (
                "\n====================================================================\n"
                "[AccessOps] Initial administrator account created\n"
                f"  Username : {uname}\n"
                f"  Password : {effective_password}\n"
                "Please log in and change this temporary password immediately.\n"
                "===================================================================="
            )
            logging.getLogger("uvicorn.error").warning(banner)
            print(banner, flush=True)


async def _sync_user_request_assignments_in_tx(
    session: AsyncSession, user_id: int
) -> None:
    """Synchronizes 'auto' request_assignees for a user based on user_hospitals."""
    await session.execute(
        text(
            """
            DELETE FROM public.request_assignees ra
            WHERE ra.user_id = :user_id
              AND ra.assignment_source = 'auto'
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.request_hospitals rh
                  INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
                  INNER JOIN public.system_users su ON su.id = uh.user_id
                  WHERE rh.request_id = ra.request_id
                    AND uh.user_id = :user_id
                    AND su.is_active = TRUE
              )
            """
        ),
        {"user_id": user_id},
    )
    await session.execute(
        text(
            """
            INSERT INTO public.request_assignees (request_id, user_id, assignment_source)
            SELECT DISTINCT rh.request_id, :user_id, 'auto'
            FROM public.request_hospitals rh
            INNER JOIN public.user_hospitals uh ON uh.hospital_id = rh.hospital_id
            INNER JOIN public.system_users su ON su.id = uh.user_id
            WHERE uh.user_id = :user_id
              AND su.is_active = TRUE
            ON CONFLICT (request_id, user_id) DO NOTHING
            """
        ),
        {"user_id": user_id},
    )


async def _sync_user_hospitals_in_tx(
    session: AsyncSession, user_id: int, hospital_codes: list[str] | None
) -> None:
    """Replaces user_hospitals rows for a user based on hospital codes."""
    if hospital_codes is None:
        return
    clean_codes = list(
        dict.fromkeys(c.strip().upper() for c in hospital_codes if c and c.strip())
    )
    await session.execute(delete(UserHospital).where(UserHospital.user_id == user_id))
    if not clean_codes:
        return
    hospital_rows = (
        (
            await session.execute(
                select(Hospital.id).where(func.upper(Hospital.code).in_(clean_codes))
            )
        )
        .scalars()
        .all()
    )
    if hospital_rows:
        stmt = (
            pg_insert(UserHospital)
            .values([{"user_id": user_id, "hospital_id": hid} for hid in hospital_rows])
            .on_conflict_do_nothing(index_elements=["user_id", "hospital_id"])
        )
        await session.execute(stmt)


async def _fetch_user_hospitals_map(
    session: AsyncSession, user_ids: list[int]
) -> dict[int, list[dict[str, str]]]:
    """Batch-fetches hospital responsibilities for a list of user IDs."""
    if not user_ids:
        return {}
    rows = (
        (
            await session.execute(
                select(
                    UserHospital.user_id,
                    Hospital.code,
                    Hospital.name_th,
                    Hospital.hospital_group,
                )
                .join(Hospital, Hospital.id == UserHospital.hospital_id)
                .where(UserHospital.user_id.in_(user_ids))
                .order_by(Hospital.code.asc())
            )
        )
        .mappings()
        .all()
    )
    result: dict[int, list[dict[str, str]]] = {}
    for row in rows:
        result.setdefault(int(row["user_id"]), []).append(
            {
                "code": row["code"],
                "name_th": row["name_th"],
                "hospital_group": row["hospital_group"],
            }
        )
    return result


async def create_user(
    username: str,
    password: str,
    full_name: str,
    role: str,
    must_change_password: int | bool = True,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Creates a new system user with hashed password."""
    await ensure_db_initialized(dsn)
    uname = (username or "").strip().lower()
    role = (role or "operator").strip().lower()

    if not uname:
        raise ValidationError("Username must not be empty")
    if role not in ("admin", "operator", "audit"):
        raise ValidationError("Role must be admin, operator, or audit")
    if len(password) < 8:
        raise ValidationError("Password must be at least 8 characters long")

    async def _run(s: AsyncSession) -> int:
        exists = (
            await s.execute(select(SystemUser.id).where(SystemUser.username == uname))
        ).scalar_one_or_none()
        if exists is not None:
            raise ValidationError(f"Username '{uname}' already exists")

        user = SystemUser(
            username=uname,
            password_hash=generate_password_hash(password),
            full_name=_clean_text(full_name),
            role=role,
            must_change_password=bool(must_change_password),
            is_active=True,
        )
        s.add(user)
        await s.flush()
        if hospital_codes is not None:
            await _sync_user_hospitals_in_tx(s, int(user.id), hospital_codes)
        return int(user.id)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        user_id = await _run(s)
        await s.commit()
        return user_id


async def get_user_by_id(
    user_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Fetches user details by user ID."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (
            (
                await s.execute(
                    select(
                        SystemUser.id,
                        SystemUser.username,
                        func.coalesce(SystemUser.full_name, "").label("full_name"),
                        SystemUser.role,
                        SystemUser.must_change_password,
                        SystemUser.is_active,
                        SystemUser.created_at,
                        SystemUser.updated_at,
                    ).where(SystemUser.id == user_id)
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        user_dict = normalize_row(row)
        hosp_map = await _fetch_user_hospitals_map(s, [user_id])
        hospitals = hosp_map.get(user_id, [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_user_by_username(
    username: str,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Fetches user details by username."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (
            (
                await s.execute(
                    select(
                        SystemUser.id,
                        SystemUser.username,
                        func.coalesce(SystemUser.full_name, "").label("full_name"),
                        SystemUser.role,
                        SystemUser.must_change_password,
                        SystemUser.is_active,
                        SystemUser.created_at,
                        SystemUser.updated_at,
                    ).where(SystemUser.username == username.strip().lower())
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        user_dict = normalize_row(row)
        hosp_map = await _fetch_user_hospitals_map(s, [int(user_dict["id"])])
        hospitals = hosp_map.get(int(user_dict["id"]), [])
        user_dict["hospitals"] = hospitals
        user_dict["hospital_codes"] = [h["code"] for h in hospitals]
        return user_dict

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_all_users(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Returns list of all registered users."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = (
            (
                await s.execute(
                    select(
                        SystemUser.id,
                        SystemUser.username,
                        func.coalesce(SystemUser.full_name, "").label("full_name"),
                        SystemUser.role,
                        SystemUser.must_change_password,
                        SystemUser.is_active,
                        SystemUser.created_at,
                        SystemUser.updated_at,
                    ).order_by(SystemUser.id.asc())
                )
            )
            .mappings()
            .all()
        )
        users = [normalize_row(r) for r in rows]
        hosp_map = await _fetch_user_hospitals_map(s, [int(u["id"]) for u in users])
        for u in users:
            hospitals = hosp_map.get(int(u["id"]), [])
            u["hospitals"] = hospitals
            u["hospital_codes"] = [h["code"] for h in hospitals]
        return users

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def update_user_password(
    user_id: int,
    new_password: str,
    clear_must_change: bool = True,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Updates password for a user and optionally clears must_change_password flag."""
    await ensure_db_initialized(dsn)
    if len(new_password) < 8:
        raise ValidationError("New password must be at least 8 characters long")

    pwd_hash = generate_password_hash(new_password)
    stmt = (
        update(SystemUser)
        .where(SystemUser.id == user_id)
        .values(password_hash=pwd_hash, must_change_password=not clear_must_change)
    )
    if session is not None:
        res = await session.execute(stmt)
        return int(res.rowcount or 0) > 0
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt)
        await s.commit()
        return int(res.rowcount or 0) > 0


async def update_user(
    user_id: int,
    full_name: str,
    role: str,
    is_active: int | bool,
    hospital_codes: list[str] | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Updates user full name, role, active status, and optional hospital responsibilities."""
    await ensure_db_initialized(dsn)
    role = (role or "operator").strip().lower()
    if role not in ("admin", "operator", "audit"):
        raise ValidationError("Role must be admin, operator, or audit")

    active_bool = bool(is_active)

    async def _run(s: AsyncSession) -> bool:
        if role != "admin" or not active_bool:
            other_admins = (
                (
                    await s.execute(
                        select(SystemUser.id).where(
                            SystemUser.role == "admin",
                            SystemUser.is_active.is_(True),
                            SystemUser.id != user_id,
                        )
                    )
                )
                .scalars()
                .all()
            )
            cur_role = (
                await s.execute(select(SystemUser.role).where(SystemUser.id == user_id))
            ).scalar_one_or_none()
            if cur_role == "admin" and len(other_admins) == 0:
                raise ValidationError(
                    "Cannot demote or deactivate the last Administrator"
                )

        res = await s.execute(
            update(SystemUser)
            .where(SystemUser.id == user_id)
            .values(
                full_name=_clean_text(full_name),
                role=role,
                is_active=active_bool,
            )
        )
        affected = int(res.rowcount or 0)
        if affected > 0:
            if hospital_codes is not None:
                await _sync_user_hospitals_in_tx(s, user_id, hospital_codes)
            await _sync_user_request_assignments_in_tx(s, user_id)
        return affected > 0

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        updated = await _run(s)
        await s.commit()
        return updated


async def reset_user_password(
    user_id: int,
    temp_password: str,
    must_change_password: int | bool = True,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Resets user password and sets must_change_password flag."""
    await ensure_db_initialized(dsn)
    if len(temp_password) < 8:
        raise ValidationError("Temporary password must be at least 8 characters long")

    pwd_hash = generate_password_hash(temp_password)
    stmt = (
        update(SystemUser)
        .where(SystemUser.id == user_id)
        .values(
            password_hash=pwd_hash,
            must_change_password=bool(must_change_password),
        )
    )
    if session is not None:
        res = await session.execute(stmt)
        return int(res.rowcount or 0) > 0
    async with get_session_context(dsn) as s:
        res = await s.execute(stmt)
        await s.commit()
        return int(res.rowcount or 0) > 0


async def delete_user(
    user_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> bool:
    """Deletes a user account, preventing deletion of the last admin."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> bool:
        target_role = (
            await s.execute(select(SystemUser.role).where(SystemUser.id == user_id))
        ).scalar_one_or_none()
        if target_role is None:
            return False

        if target_role == "admin":
            other_admins = (
                (
                    await s.execute(
                        select(SystemUser.id).where(
                            SystemUser.role == "admin",
                            SystemUser.is_active.is_(True),
                            SystemUser.id != user_id,
                        )
                    )
                )
                .scalars()
                .all()
            )
            if len(other_admins) == 0:
                raise ValidationError("Cannot delete the last Administrator account")

        res = await s.execute(delete(SystemUser).where(SystemUser.id == user_id))
        return int(res.rowcount or 0) > 0

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted
