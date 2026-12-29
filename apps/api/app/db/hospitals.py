"""Hospital site CRUD and document pattern matching via SQLAlchemy 2.0 Async."""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any

from sqlalchemy import delete, func, or_, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.exceptions import ConflictError, NotFoundError, ValidationError
from .common import _clean_text
from .engine import (
    ensure_db_initialized,
    get_session_context,
    is_unique_violation,
    normalize_row,
)
from .models.master import Hospital
from .models.requests import RequestHospital
from .models.sync import SyncPattern

VALID_HOSPITAL_GROUPS = ("phyathai", "paolo", "prasit", "other")
_REGEX_META_RE = re.compile(r"[\^\$\.\*\+\?\[\]\(\)\|\\]")


def _hospital_lookup_candidates(
    label: str,
    prefixes: Sequence[str],
) -> list[str]:
    """Returns normalized hospital name variants generated from DB-configured prefixes."""
    clean = label.strip()
    if not clean:
        return []
    candidates = [clean]
    for prefix in prefixes:
        p = prefix.strip()
        if not p:
            continue
        if clean.startswith(p):
            rest = clean.removeprefix(p).lstrip()
            if not rest:
                continue
            for other in prefixes:
                op = other.strip()
                if not op:
                    continue
                candidates.append(f"{op} {rest}")
                candidates.append(f"{op}{rest}")
            break
    return list(dict.fromkeys(candidates))


def normalize_patterns(patterns: list[str] | None) -> list[str]:
    """Trims, drops empty entries, and deduplicates pattern lists preserving order."""
    if not patterns:
        return []
    seen: set[str] = set()
    result: list[str] = []
    for item in patterns:
        clean = (item or "").strip()
        if not clean:
            continue
        key = clean.casefold()
        if key not in seen:
            seen.add(key)
            result.append(clean)
    return result


def is_regex_pattern(pattern: str) -> bool:
    """Returns True when a Ref No pattern should be evaluated as a regular expression."""
    return bool(_REGEX_META_RE.search(pattern))


def validate_ref_no_patterns(patterns: list[str]) -> None:
    """Validates regex syntax for regex-style Ref No patterns."""
    for pat in patterns:
        if is_regex_pattern(pat):
            try:
                re.compile(pat, re.IGNORECASE)
            except re.error as exc:
                raise ValidationError(
                    f"Invalid Ref No regex pattern '{pat}': {exc}"
                ) from exc


def _format_hospital_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "code": row["code"],
        "name_th": row["name_th"],
        "name_en": row.get("name_en"),
        "hospital_group": row["hospital_group"],
        "name_patterns": list(row.get("name_patterns") or []),
        "ref_no_patterns": list(row.get("ref_no_patterns") or []),
        "is_active": bool(row["is_active"]),
        "request_count": int(row.get("request_count") or 0),
        "user_count": int(row.get("user_count") or 0),
        "created_at": str(row["created_at"]) if row.get("created_at") else None,
        "updated_at": str(row["updated_at"]) if row.get("updated_at") else None,
    }


async def list_hospitals(
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Returns all hospitals ordered by code ASC with request and user counts."""
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT
            h.id,
            h.code,
            h.name_th,
            h.name_en,
            h.hospital_group,
            COALESCE(h.name_patterns, '{}'::TEXT[]) AS name_patterns,
            COALESCE(h.ref_no_patterns, '{}'::TEXT[]) AS ref_no_patterns,
            h.is_active,
            h.created_at,
            h.updated_at,
            COALESCE(rc.cnt, 0) AS request_count,
            COALESCE(uc.cnt, 0) AS user_count
        FROM public.hospitals h
        LEFT JOIN (
            SELECT hospital_id, COUNT(*) AS cnt
            FROM public.request_hospitals
            GROUP BY hospital_id
        ) rc ON rc.hospital_id = h.id
        LEFT JOIN (
            SELECT hospital_id, COUNT(*) AS cnt
            FROM public.user_hospitals
            GROUP BY hospital_id
        ) uc ON uc.hospital_id = h.id
        ORDER BY h.code ASC, h.id ASC
        """
    )

    async def _run(s: AsyncSession) -> list[dict[str, Any]]:
        rows = (await s.execute(stmt)).mappings().all()
        return [_format_hospital_row(normalize_row(r)) for r in rows]

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def get_hospital_by_id(
    hospital_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    """Returns a single hospital with request and user counts, or None if not found."""
    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT
            h.id,
            h.code,
            h.name_th,
            h.name_en,
            h.hospital_group,
            COALESCE(h.name_patterns, '{}'::TEXT[]) AS name_patterns,
            COALESCE(h.ref_no_patterns, '{}'::TEXT[]) AS ref_no_patterns,
            h.is_active,
            h.created_at,
            h.updated_at,
            COALESCE(rc.cnt, 0) AS request_count,
            COALESCE(uc.cnt, 0) AS user_count
        FROM public.hospitals h
        LEFT JOIN (
            SELECT hospital_id, COUNT(*) AS cnt
            FROM public.request_hospitals
            WHERE hospital_id = :hospital_id
            GROUP BY hospital_id
        ) rc ON rc.hospital_id = h.id
        LEFT JOIN (
            SELECT hospital_id, COUNT(*) AS cnt
            FROM public.user_hospitals
            WHERE hospital_id = :hospital_id
            GROUP BY hospital_id
        ) uc ON uc.hospital_id = h.id
        WHERE h.id = :hospital_id
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (await s.execute(stmt, {"hospital_id": hospital_id})).mappings().first()
        return _format_hospital_row(normalize_row(row)) if row else None

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


def _validate_hospital_fields(
    code: str,
    name_th: str,
    name_en: str | None,
    hospital_group: str,
    name_patterns: list[str] | None,
    ref_no_patterns: list[str] | None,
) -> tuple[str, str, str | None, str, list[str], list[str]]:
    clean_code = (code or "").strip().upper()
    clean_name_th = (name_th or "").strip()
    clean_name_en = _clean_text(name_en)
    clean_group = (hospital_group or "other").strip().lower()
    clean_name_patterns = normalize_patterns(name_patterns)
    clean_ref_patterns = normalize_patterns(ref_no_patterns)

    if not clean_code:
        raise ValidationError("Hospital code must not be empty")
    if not clean_name_th:
        raise ValidationError("Hospital Thai name must not be empty")
    if clean_group not in VALID_HOSPITAL_GROUPS:
        raise ValidationError(
            f"Hospital group must be one of: {', '.join(VALID_HOSPITAL_GROUPS)}"
        )
    validate_ref_no_patterns(clean_ref_patterns)

    return (
        clean_code,
        clean_name_th,
        clean_name_en,
        clean_group,
        clean_name_patterns,
        clean_ref_patterns,
    )


async def create_hospital(
    *,
    code: str,
    name_th: str,
    name_en: str | None = None,
    hospital_group: str = "other",
    name_patterns: list[str] | None = None,
    ref_no_patterns: list[str] | None = None,
    is_active: bool = True,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Creates a new hospital site with optional document matching patterns."""
    await ensure_db_initialized(dsn)
    (
        clean_code,
        clean_name_th,
        clean_name_en,
        clean_group,
        clean_name_patterns,
        clean_ref_patterns,
    ) = _validate_hospital_fields(
        code=code,
        name_th=name_th,
        name_en=name_en,
        hospital_group=hospital_group,
        name_patterns=name_patterns,
        ref_no_patterns=ref_no_patterns,
    )

    async def _run(s: AsyncSession) -> dict[str, Any]:
        dup = (
            (
                await s.execute(
                    select(Hospital.id, Hospital.code, Hospital.name_th)
                    .where(
                        or_(
                            Hospital.code == clean_code,
                            Hospital.name_th == clean_name_th,
                        )
                    )
                    .limit(1)
                )
            )
            .mappings()
            .first()
        )
        if dup:
            if dup["code"] == clean_code:
                raise ConflictError(f"Hospital code '{clean_code}' already exists")
            raise ConflictError(f"Hospital name '{clean_name_th}' already exists")

        hosp = Hospital(
            code=clean_code,
            name_th=clean_name_th,
            name_en=clean_name_en,
            hospital_group=clean_group,
            name_patterns=clean_name_patterns,
            ref_no_patterns=clean_ref_patterns,
            is_active=bool(is_active),
        )
        try:
            s.add(hosp)
            await s.flush()
            await s.refresh(hosp)
        except IntegrityError as exc:
            if is_unique_violation(exc):
                raise ConflictError(
                    "Hospital code or Thai name already exists"
                ) from exc
            raise

        return _format_hospital_row(
            normalize_row(
                {
                    "id": hosp.id,
                    "code": hosp.code,
                    "name_th": hosp.name_th,
                    "name_en": hosp.name_en,
                    "hospital_group": hosp.hospital_group,
                    "name_patterns": hosp.name_patterns,
                    "ref_no_patterns": hosp.ref_no_patterns,
                    "is_active": hosp.is_active,
                    "created_at": hosp.created_at,
                    "updated_at": hosp.updated_at,
                    "request_count": 0,
                    "user_count": 0,
                }
            )
        )

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        created = await _run(s)
        await s.commit()
        return created


async def update_hospital(
    hospital_id: int,
    *,
    code: str,
    name_th: str,
    name_en: str | None = None,
    hospital_group: str = "other",
    name_patterns: list[str] | None = None,
    ref_no_patterns: list[str] | None = None,
    is_active: bool = True,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Updates an existing hospital site and its document matching patterns."""
    await ensure_db_initialized(dsn)
    (
        clean_code,
        clean_name_th,
        clean_name_en,
        clean_group,
        clean_name_patterns,
        clean_ref_patterns,
    ) = _validate_hospital_fields(
        code=code,
        name_th=name_th,
        name_en=name_en,
        hospital_group=hospital_group,
        name_patterns=name_patterns,
        ref_no_patterns=ref_no_patterns,
    )

    async def _run(s: AsyncSession) -> None:
        exists = (
            await s.execute(select(Hospital.id).where(Hospital.id == hospital_id))
        ).scalar_one_or_none()
        if exists is None:
            raise NotFoundError("Hospital site not found")

        dup = (
            (
                await s.execute(
                    select(Hospital.id, Hospital.code, Hospital.name_th)
                    .where(
                        or_(
                            Hospital.code == clean_code,
                            Hospital.name_th == clean_name_th,
                        ),
                        Hospital.id != hospital_id,
                    )
                    .limit(1)
                )
            )
            .mappings()
            .first()
        )
        if dup:
            if dup["code"] == clean_code:
                raise ConflictError(f"Hospital code '{clean_code}' already exists")
            raise ConflictError(f"Hospital name '{clean_name_th}' already exists")

        try:
            await s.execute(
                update(Hospital)
                .where(Hospital.id == hospital_id)
                .values(
                    code=clean_code,
                    name_th=clean_name_th,
                    name_en=clean_name_en,
                    hospital_group=clean_group,
                    name_patterns=clean_name_patterns,
                    ref_no_patterns=clean_ref_patterns,
                    is_active=bool(is_active),
                )
            )
            await s.flush()
        except IntegrityError as exc:
            if is_unique_violation(exc):
                raise ConflictError(
                    "Hospital code or Thai name already exists"
                ) from exc
            raise

    if session is not None:
        await _run(session)
        updated = await get_hospital_by_id(hospital_id, dsn=dsn, session=session)
    else:
        async with get_session_context(dsn) as s:
            await _run(s)
            await s.commit()
        updated = await get_hospital_by_id(hospital_id, dsn=dsn)

    if not updated:
        raise NotFoundError("Hospital site not found")
    return updated


async def delete_hospital(
    hospital_id: int,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Deletes a hospital site if no requests reference it; raises ConflictError otherwise."""
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        existing = (
            (
                await s.execute(
                    select(Hospital.id, Hospital.code, Hospital.name_th).where(
                        Hospital.id == hospital_id
                    )
                )
            )
            .mappings()
            .first()
        )
        if not existing:
            raise NotFoundError("Hospital site not found")

        req_cnt = int(
            (
                await s.execute(
                    select(func.count())
                    .select_from(RequestHospital)
                    .where(RequestHospital.hospital_id == hospital_id)
                )
            ).scalar_one()
        )
        if req_cnt > 0:
            raise ConflictError(
                f"Cannot delete hospital '{existing['code']}' because it is linked to "
                f"{req_cnt} request(s). Deactivate the hospital site instead."
            )

        await s.execute(delete(Hospital).where(Hospital.id == hospital_id))
        return dict(existing)

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        deleted = await _run(s)
        await s.commit()
        return deleted


def _match_label_to_hospital(
    label: str,
    hospitals: list[dict[str, Any]],
    prefixes: Sequence[str],
) -> int | None:
    """Matches a single extracted hospital label against active hospitals."""
    candidates = _hospital_lookup_candidates(label, prefixes)
    cand_fold = {c.casefold() for c in candidates if c}
    label_upper = label.strip().upper()

    for h in hospitals:
        if h["code"].upper() == label_upper:
            return int(h["id"])
        if h["name_th"].strip().casefold() in cand_fold:
            return int(h["id"])
        name_en = (h.get("name_en") or "").strip()
        if name_en and name_en.casefold() in cand_fold:
            return int(h["id"])

    for h in hospitals:
        for pat in h.get("name_patterns") or []:
            pat_clean = pat.strip()
            if not pat_clean:
                continue
            if pat_clean.casefold() in cand_fold:
                return int(h["id"])

    for h in hospitals:
        for pat in h.get("name_patterns") or []:
            pat_clean = pat.strip()
            if len(pat_clean) < 2:
                continue
            pat_fold = pat_clean.casefold()
            if any(pat_fold in c for c in cand_fold):
                return int(h["id"])

    return None


def _match_ref_no_to_hospital_ids(
    ref_no: str, hospitals: list[dict[str, Any]]
) -> list[int]:
    """Matches a request Ref No against active hospitals' ref_no_patterns."""
    clean_ref = (ref_no or "").strip()
    if not clean_ref:
        return []
    matched: list[int] = []
    ref_upper = clean_ref.upper()
    for h in hospitals:
        for pat in h.get("ref_no_patterns") or []:
            pat_clean = pat.strip()
            if not pat_clean:
                continue
            if is_regex_pattern(pat_clean):
                try:
                    if re.search(pat_clean, clean_ref, re.IGNORECASE):
                        matched.append(int(h["id"]))
                        break
                except re.error:
                    continue
            elif ref_upper.startswith(pat_clean.upper()):
                matched.append(int(h["id"]))
                break
    return matched


async def _load_hospital_name_prefixes(session: AsyncSession) -> list[str]:
    """Loads active hospital_name_prefix values from public.sync_patterns."""
    rows = (
        (
            await session.execute(
                select(SyncPattern.pattern_value)
                .where(
                    SyncPattern.pattern_type == "hospital_name_prefix",
                    SyncPattern.is_active.is_(True),
                )
                .order_by(SyncPattern.sort_order.asc(), SyncPattern.id.asc())
            )
        )
        .scalars()
        .all()
    )
    prefixes = [str(r).strip() for r in rows if str(r).strip()]
    if not prefixes:
        from ..services.sync.patterns import SyncPatternConfigError

        raise SyncPatternConfigError(
            "Missing required active sync pattern(s): hospital_name_prefix"
        )
    return prefixes


async def match_hospital_ids_for_record(
    session: AsyncSession,
    hosp_labels: list[str],
    ref_no: str = "",
    *,
    hospital_name_prefixes: Sequence[str] | None = None,
) -> tuple[list[tuple[int, str]], list[str]]:
    """Matches extracted hospital labels against active hospitals without creating rows."""
    prefixes = (
        list(hospital_name_prefixes)
        if hospital_name_prefixes is not None
        else await _load_hospital_name_prefixes(session)
    )
    if not prefixes:
        from ..services.sync.patterns import SyncPatternConfigError

        raise SyncPatternConfigError(
            "Missing required active sync pattern(s): hospital_name_prefix"
        )

    rows = (
        (
            await session.execute(
                select(
                    Hospital.id,
                    Hospital.code,
                    Hospital.name_th,
                    Hospital.name_en,
                    func.coalesce(Hospital.name_patterns, text("'{}'::TEXT[]")).label(
                        "name_patterns"
                    ),
                    func.coalesce(Hospital.ref_no_patterns, text("'{}'::TEXT[]")).label(
                        "ref_no_patterns"
                    ),
                )
                .where(Hospital.is_active.is_(True))
                .order_by(Hospital.code.asc(), Hospital.id.asc())
            )
        )
        .mappings()
        .all()
    )
    hospitals = [dict(r) for r in rows]

    matched_pairs: list[tuple[int, str]] = []
    matched_ids: set[int] = set()
    unmatched_labels: list[str] = []

    for label in dict.fromkeys(hosp_labels):
        hid = _match_label_to_hospital(label, hospitals, prefixes)
        if hid is not None:
            if hid not in matched_ids:
                matched_ids.add(hid)
                matched_pairs.append((hid, label))
        else:
            unmatched_labels.append(label)

    if not matched_pairs and ref_no:
        for hid in _match_ref_no_to_hospital_ids(ref_no, hospitals):
            if hid not in matched_ids:
                matched_ids.add(hid)
                matched_pairs.append((hid, f"ref_no:{ref_no}"))

    return matched_pairs, unmatched_labels


async def match_hospital_ids_by_labels(
    hosp_labels: list[str],
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> list[int]:
    """Matches extracted hospital labels against active hospitals and returns matched IDs."""
    if not hosp_labels:
        return []
    await ensure_db_initialized(dsn)
    if session is not None:
        matched_pairs, _ = await match_hospital_ids_for_record(session, hosp_labels)
        return [hid for hid, _ in matched_pairs]
    async with get_session_context(dsn) as s:
        matched_pairs, _ = await match_hospital_ids_for_record(s, hosp_labels)
        return [hid for hid, _ in matched_pairs]
