"""Sync & name pattern CRUD and read-only catalog queries via SQLAlchemy 2.0 Async."""

from __future__ import annotations

from typing import Any

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.exceptions import ConflictError, NotFoundError
from .common import _clean_text
from .engine import (
    ensure_db_initialized,
    get_session_context,
    is_unique_violation,
    normalize_row,
)
from .models.master import Hospital
from .models.sync import SyncPattern


def _format_sync_pattern_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "pattern_type": row["pattern_type"],
        "pattern_value": row["pattern_value"],
        "match_mode": row["match_mode"],
        "target_value": row.get("target_value"),
        "description": row.get("description"),
        "sort_order": int(row.get("sort_order") or 0),
        "is_active": bool(row["is_active"]),
        "updated_by": int(row["updated_by"])
        if row.get("updated_by") is not None
        else None,
        "updated_by_username": row.get("updated_by_username"),
        "created_at": str(row["created_at"]) if row.get("created_at") else None,
        "updated_at": str(row["updated_at"]) if row.get("updated_at") else None,
    }


async def list_sync_patterns(
    *,
    pattern_type: str | None = None,
    is_active: bool | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Returns sync patterns ordered by pattern_type, sort_order, id."""
    await ensure_db_initialized(dsn)
    clauses: list[str] = []
    params: dict[str, Any] = {}
    if pattern_type:
        clauses.append("sp.pattern_type = :pattern_type")
        params["pattern_type"] = pattern_type
    if is_active is not None:
        clauses.append("sp.is_active = :is_active")
        params["is_active"] = bool(is_active)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    stmt = text(
        f"""
        SELECT
            sp.id,
            sp.pattern_type,
            sp.pattern_value,
            sp.match_mode,
            sp.target_value,
            sp.description,
            sp.sort_order,
            sp.is_active,
            sp.updated_by,
            su.username AS updated_by_username,
            sp.created_at,
            sp.updated_at
        FROM public.sync_patterns sp
        LEFT JOIN public.system_users su ON su.id = sp.updated_by
        {where_sql}
        ORDER BY sp.pattern_type ASC, sp.sort_order ASC, sp.id ASC
        """
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = (await s.execute(stmt, params)).mappings().all()
        return [_format_sync_pattern_row(normalize_row(r)) for r in rows]

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def list_active_sync_patterns(
    *,
    pattern_type: str | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Returns only active sync patterns ordered by pattern_type, sort_order, id."""
    return await list_sync_patterns(
        pattern_type=pattern_type,
        is_active=True,
        dsn=dsn,
        session=session,
    )


async def get_sync_pattern_by_id(
    pattern_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Returns a single sync pattern by ID, or None if not found."""
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT
            sp.id,
            sp.pattern_type,
            sp.pattern_value,
            sp.match_mode,
            sp.target_value,
            sp.description,
            sp.sort_order,
            sp.is_active,
            sp.updated_by,
            su.username AS updated_by_username,
            sp.created_at,
            sp.updated_at
        FROM public.sync_patterns sp
        LEFT JOIN public.system_users su ON su.id = sp.updated_by
        WHERE sp.id = :pattern_id
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"pattern_id": pattern_id})).mappings().first()
        return _format_sync_pattern_row(normalize_row(row)) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def create_sync_pattern(
    *,
    pattern_type: str,
    pattern_value: str,
    match_mode: str,
    target_value: str | None = None,
    description: str | None = None,
    sort_order: int = 0,
    is_active: bool = True,
    updated_by: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Creates a new sync pattern row."""
    await ensure_db_initialized(dsn)
    clean_value = pattern_value.strip()
    clean_target = _clean_text(target_value)
    clean_desc = _clean_text(description)

    async def _run(s: AsyncSession) -> int:
        row = SyncPattern(
            pattern_type=pattern_type,
            pattern_value=clean_value,
            match_mode=match_mode,
            target_value=clean_target,
            description=clean_desc,
            sort_order=int(sort_order),
            is_active=bool(is_active),
            updated_by=updated_by,
        )
        try:
            s.add(row)
            await s.flush()
            return int(row.id)
        except IntegrityError as exc:
            if is_unique_violation(exc):
                raise ConflictError(
                    f"Sync pattern '{clean_value}' already exists for type '{pattern_type}' "
                    f"with mode '{match_mode}'"
                ) from exc
            raise

    if session is not None:
        new_id = await _run(session)
        created = await get_sync_pattern_by_id(new_id, dsn=dsn, session=session)
    else:
        async with get_session_context(dsn) as s:
            new_id = await _run(s)
            await s.commit()
        created = await get_sync_pattern_by_id(new_id, dsn=dsn)

    if not created:
        raise NotFoundError("Sync pattern not found after creation")
    return created


async def update_sync_pattern(
    pattern_id: int,
    *,
    pattern_type: str,
    pattern_value: str,
    match_mode: str,
    target_value: str | None = None,
    description: str | None = None,
    sort_order: int = 0,
    is_active: bool = True,
    updated_by: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Updates an existing sync pattern row."""
    await ensure_db_initialized(dsn)
    clean_value = pattern_value.strip()
    clean_target = _clean_text(target_value)
    clean_desc = _clean_text(description)

    async def _run(s: AsyncSession) -> None:
        exists = (
            await s.execute(select(SyncPattern.id).where(SyncPattern.id == pattern_id))
        ).scalar_one_or_none()
        if exists is None:
            raise NotFoundError("Sync pattern not found")

        try:
            await s.execute(
                update(SyncPattern)
                .where(SyncPattern.id == pattern_id)
                .values(
                    pattern_type=pattern_type,
                    pattern_value=clean_value,
                    match_mode=match_mode,
                    target_value=clean_target,
                    description=clean_desc,
                    sort_order=int(sort_order),
                    is_active=bool(is_active),
                    updated_by=updated_by,
                )
            )
            await s.flush()
        except IntegrityError as exc:
            if is_unique_violation(exc):
                raise ConflictError(
                    f"Sync pattern '{clean_value}' already exists for type '{pattern_type}' "
                    f"with mode '{match_mode}'"
                ) from exc
            raise

    if session is not None:
        await _run(session)
        updated = await get_sync_pattern_by_id(pattern_id, dsn=dsn, session=session)
    else:
        async with get_session_context(dsn) as s:
            await _run(s)
            await s.commit()
        updated = await get_sync_pattern_by_id(pattern_id, dsn=dsn)

    if not updated:
        raise NotFoundError("Sync pattern not found")
    return updated


async def delete_sync_pattern(
    pattern_id: int,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Deletes a sync pattern row and returns its previous metadata."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        existing = await get_sync_pattern_by_id(pattern_id, dsn=dsn, session=s)
        if not existing:
            raise NotFoundError("Sync pattern not found")
        await s.execute(delete(SyncPattern).where(SyncPattern.id == pattern_id))
        return existing

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted


async def count_active_patterns_by_type(
    pattern_type: str,
    *,
    exclude_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> int:
    """Counts active patterns of the given type, optionally excluding one ID."""
    await ensure_db_initialized(dsn)
    stmt = (
        select(func.count())
        .select_from(SyncPattern)
        .where(
            SyncPattern.pattern_type == pattern_type,
            SyncPattern.is_active.is_(True),
        )
    )
    if exclude_id is not None:
        stmt = stmt.where(SyncPattern.id != exclude_id)

    async def _run(s: AsyncSession) -> int:
        return int((await s.execute(stmt)).scalar_one())

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_adscript_catalog_data(
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Returns active hospitals and prefix patterns required by frontend adscript resolution."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        hosp_rows = (
            (
                await s.execute(
                    select(
                        Hospital.code,
                        Hospital.name_th,
                        Hospital.name_en,
                        Hospital.hospital_group,
                        func.coalesce(
                            Hospital.name_patterns, text("'{}'::TEXT[]")
                        ).label("name_patterns"),
                        func.coalesce(
                            Hospital.ref_no_patterns, text("'{}'::TEXT[]")
                        ).label("ref_no_patterns"),
                    )
                    .where(Hospital.is_active.is_(True))
                    .order_by(Hospital.code.asc(), Hospital.id.asc())
                )
            )
            .mappings()
            .all()
        )

        pat_rows = (
            (
                await s.execute(
                    select(
                        SyncPattern.pattern_type,
                        SyncPattern.pattern_value,
                        SyncPattern.match_mode,
                        SyncPattern.target_value,
                        SyncPattern.sort_order,
                    )
                    .where(
                        SyncPattern.is_active.is_(True),
                        SyncPattern.pattern_type.in_(
                            ("hospital_name_prefix", "adscript_multisite_prefix")
                        ),
                    )
                    .order_by(
                        SyncPattern.pattern_type.asc(),
                        SyncPattern.sort_order.asc(),
                        SyncPattern.id.asc(),
                    )
                )
            )
            .mappings()
            .all()
        )

        hospital_name_prefixes: list[str] = []
        multisite_ref_prefixes: list[dict[str, str]] = []
        for p in pat_rows:
            if p["pattern_type"] == "hospital_name_prefix":
                hospital_name_prefixes.append(str(p["pattern_value"]))
            elif p["pattern_type"] == "adscript_multisite_prefix" and p.get(
                "target_value"
            ):
                multisite_ref_prefixes.append(
                    {
                        "prefix": str(p["pattern_value"]),
                        "office_code": str(p["target_value"]),
                    }
                )

        return {
            "hospitals": [
                {
                    "code": str(r["code"]),
                    "name_th": str(r["name_th"]),
                    "name_en": r.get("name_en"),
                    "hospital_group": str(r["hospital_group"]),
                    "name_patterns": list(r.get("name_patterns") or []),
                    "ref_no_patterns": list(r.get("ref_no_patterns") or []),
                }
                for r in hosp_rows
            ],
            "hospital_name_prefixes": hospital_name_prefixes,
            "multisite_ref_prefixes": multisite_ref_prefixes,
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)
