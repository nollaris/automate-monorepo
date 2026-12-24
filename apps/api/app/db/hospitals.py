"""Hospital site CRUD and document pattern matching."""

import re
from typing import Any

import psycopg

from ..core.exceptions import ConflictError, NotFoundError, ValidationError
from .common import _clean_text
from .connection import ensure_db_initialized, get_db_connection

VALID_HOSPITAL_GROUPS = ("phyathai", "paolo", "prasit", "other")
_REGEX_META_RE = re.compile(r"[\^\$\.\*\+\?\[\]\(\)\|\\]")


def _hospital_lookup_candidates(label: str) -> list[str]:
    """Returns normalized Thai hospital name variants (โรงพยาบาล <-> รพ.) for lookup."""
    clean = label.strip()
    candidates = [clean]
    if clean.startswith("โรงพยาบาล"):
        rest = clean.removeprefix("โรงพยาบาล").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"รพ.{rest}"])
    elif clean.startswith("รพ."):
        rest = clean.removeprefix("รพ.").lstrip()
        if rest:
            candidates.extend([f"รพ. {rest}", f"โรงพยาบาล{rest}", f"โรงพยาบาล {rest}"])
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


def list_hospitals(dsn: str | None = None) -> list[dict[str, Any]]:
    """Returns all hospitals ordered by code ASC with request and user counts."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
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
        return [_format_hospital_row(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def get_hospital_by_id(
    hospital_id: int, dsn: str | None = None
) -> dict[str, Any] | None:
    """Returns a single hospital with request and user counts, or None if not found."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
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
                WHERE hospital_id = %s
                GROUP BY hospital_id
            ) rc ON rc.hospital_id = h.id
            LEFT JOIN (
                SELECT hospital_id, COUNT(*) AS cnt
                FROM public.user_hospitals
                WHERE hospital_id = %s
                GROUP BY hospital_id
            ) uc ON uc.hospital_id = h.id
            WHERE h.id = %s
            """,
            (hospital_id, hospital_id, hospital_id),
        )
        row = cursor.fetchone()
        return _format_hospital_row(row) if row else None
    finally:
        conn.close()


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


def create_hospital(
    *,
    code: str,
    name_th: str,
    name_en: str | None = None,
    hospital_group: str = "other",
    name_patterns: list[str] | None = None,
    ref_no_patterns: list[str] | None = None,
    is_active: bool = True,
    dsn: str | None = None,
) -> dict[str, Any]:
    """Creates a new hospital site with optional document matching patterns."""
    ensure_db_initialized(dsn)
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

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, code, name_th FROM public.hospitals WHERE code = %s OR name_th = %s LIMIT 1",
            (clean_code, clean_name_th),
        )
        dup = cursor.fetchone()
        if dup:
            if dup["code"] == clean_code:
                raise ConflictError(f"Hospital code '{clean_code}' already exists")
            raise ConflictError(f"Hospital name '{clean_name_th}' already exists")

        cursor.execute(
            """
            INSERT INTO public.hospitals (
                code, name_th, name_en, hospital_group,
                name_patterns, ref_no_patterns, is_active
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, code, name_th, name_en, hospital_group,
                      name_patterns, ref_no_patterns, is_active,
                      created_at, updated_at,
                      0 AS request_count, 0 AS user_count
            """,
            (
                clean_code,
                clean_name_th,
                clean_name_en,
                clean_group,
                clean_name_patterns,
                clean_ref_patterns,
                bool(is_active),
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return _format_hospital_row(row)
    except psycopg.errors.UniqueViolation as exc:
        conn.rollback()
        raise ConflictError("Hospital code or Thai name already exists") from exc
    finally:
        conn.close()


def update_hospital(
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
) -> dict[str, Any]:
    """Updates an existing hospital site and its document matching patterns."""
    ensure_db_initialized(dsn)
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

    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM public.hospitals WHERE id = %s",
            (hospital_id,),
        )
        if not cursor.fetchone():
            raise NotFoundError("Hospital site not found")

        cursor.execute(
            """
            SELECT id, code, name_th FROM public.hospitals
            WHERE (code = %s OR name_th = %s) AND id <> %s
            LIMIT 1
            """,
            (clean_code, clean_name_th, hospital_id),
        )
        dup = cursor.fetchone()
        if dup:
            if dup["code"] == clean_code:
                raise ConflictError(f"Hospital code '{clean_code}' already exists")
            raise ConflictError(f"Hospital name '{clean_name_th}' already exists")

        cursor.execute(
            """
            UPDATE public.hospitals
            SET code = %s,
                name_th = %s,
                name_en = %s,
                hospital_group = %s,
                name_patterns = %s,
                ref_no_patterns = %s,
                is_active = %s
            WHERE id = %s
            RETURNING id
            """,
            (
                clean_code,
                clean_name_th,
                clean_name_en,
                clean_group,
                clean_name_patterns,
                clean_ref_patterns,
                bool(is_active),
                hospital_id,
            ),
        )
        conn.commit()
    except psycopg.errors.UniqueViolation as exc:
        conn.rollback()
        raise ConflictError("Hospital code or Thai name already exists") from exc
    finally:
        conn.close()

    updated = get_hospital_by_id(hospital_id, dsn=dsn)
    if not updated:
        raise NotFoundError("Hospital site not found")
    return updated


def delete_hospital(hospital_id: int, dsn: str | None = None) -> dict[str, Any]:
    """Deletes a hospital site if no requests reference it; raises ConflictError otherwise."""
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, code, name_th FROM public.hospitals WHERE id = %s",
            (hospital_id,),
        )
        existing = cursor.fetchone()
        if not existing:
            raise NotFoundError("Hospital site not found")

        cursor.execute(
            "SELECT COUNT(*) AS cnt FROM public.request_hospitals WHERE hospital_id = %s",
            (hospital_id,),
        )
        req_cnt = int((cursor.fetchone() or {}).get("cnt") or 0)
        if req_cnt > 0:
            raise ConflictError(
                f"Cannot delete hospital '{existing['code']}' because it is linked to "
                f"{req_cnt} request(s). Deactivate the hospital site instead."
            )

        cursor.execute("DELETE FROM public.hospitals WHERE id = %s", (hospital_id,))
        conn.commit()
        return dict(existing)
    finally:
        conn.close()


def _match_label_to_hospital(label: str, hospitals: list[dict[str, Any]]) -> int | None:
    """Matches a single extracted hospital label against active hospitals."""
    candidates = _hospital_lookup_candidates(label)
    cand_fold = {c.casefold() for c in candidates if c}
    label_upper = label.strip().upper()

    # 1. Exact match against code, name_th, or name_en
    for h in hospitals:
        if h["code"].upper() == label_upper:
            return int(h["id"])
        if h["name_th"].strip().casefold() in cand_fold:
            return int(h["id"])
        name_en = (h.get("name_en") or "").strip()
        if name_en and name_en.casefold() in cand_fold:
            return int(h["id"])

    # 2. Exact match against name_patterns
    for h in hospitals:
        for pat in h.get("name_patterns") or []:
            pat_clean = pat.strip()
            if not pat_clean:
                continue
            pat_fold = pat_clean.casefold()
            if pat_fold in cand_fold:
                return int(h["id"])

    # 3. Substring match against name_patterns (length >= 2 to avoid overly broad hits)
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


def match_hospital_ids_for_record(
    cursor: psycopg.Cursor[Any],
    hosp_labels: list[str],
    ref_no: str = "",
) -> tuple[list[tuple[int, str]], list[str]]:
    """
    Matches extracted hospital labels (and Ref No fallback) against active hospitals
    in public.hospitals WITHOUT ever creating new hospital rows.

    Returns (matched_pairs, unmatched_labels) where matched_pairs contains
    (hospital_id, raw_label) tuples deduplicated by hospital_id.
    """
    cursor.execute(
        """
        SELECT
            id,
            code,
            name_th,
            name_en,
            COALESCE(name_patterns, '{}'::TEXT[]) AS name_patterns,
            COALESCE(ref_no_patterns, '{}'::TEXT[]) AS ref_no_patterns
        FROM public.hospitals
        WHERE is_active = TRUE
        ORDER BY code ASC, id ASC
        """
    )
    hospitals = list(cursor.fetchall())

    matched_pairs: list[tuple[int, str]] = []
    matched_ids: set[int] = set()
    unmatched_labels: list[str] = []

    for label in dict.fromkeys(hosp_labels):
        hid = _match_label_to_hospital(label, hospitals)
        if hid is not None:
            if hid not in matched_ids:
                matched_ids.add(hid)
                matched_pairs.append((hid, label))
        else:
            unmatched_labels.append(label)

    # If no hospital matched from labels, fall back to Ref No patterns
    if not matched_pairs and ref_no:
        for hid in _match_ref_no_to_hospital_ids(ref_no, hospitals):
            if hid not in matched_ids:
                matched_ids.add(hid)
                matched_pairs.append((hid, f"ref_no:{ref_no}"))

    return matched_pairs, unmatched_labels


def match_hospital_ids_by_labels(
    hosp_labels: list[str],
    dsn: str | None = None,
) -> list[int]:
    """Matches extracted hospital labels against active hospitals and returns matched IDs."""
    if not hosp_labels:
        return []
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        matched_pairs, _ = match_hospital_ids_for_record(cursor, hosp_labels)
        return [hid for hid, _ in matched_pairs]
    finally:
        conn.close()
