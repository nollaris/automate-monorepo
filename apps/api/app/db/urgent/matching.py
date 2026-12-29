"""Portal request matching and candidate review operations for urgent requests."""

from __future__ import annotations

import logging
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..common import _clean_text
from ..engine import ensure_db_initialized, get_session_context, normalize_row
from .hydration import _base_select_columns, _hydrate_urgent_rows, _to_iso

logger = logging.getLogger(__name__)


async def _try_match_by_ref_no_in_tx(
    session: AsyncSession,
    urgent_id: int,
    request_id_text: str | None,
) -> bool:
    """Attempts to auto-link an urgent request to a portal user_request by exact ref_no."""
    ref = _clean_text(request_id_text)
    if not ref:
        return False

    matches = (
        (
            await session.execute(
                text(
                    """
                SELECT r.id
                FROM public.user_requests r
                WHERE upper(btrim(r.ref_no)) = upper(btrim(:ref))
                  AND NOT EXISTS (
                      SELECT 1
                      FROM public.urgent_match_links ml_conf
                      WHERE ml_conf.request_id = r.id
                        AND ml_conf.link_status = 'confirmed'
                        AND ml_conf.urgent_request_id <> :urgent_id
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM public.urgent_match_links ml_block
                      WHERE ml_block.urgent_request_id = :urgent_id
                        AND ml_block.request_id = r.id
                        AND ml_block.link_status IN ('rejected', 'unlinked')
                  )
                ORDER BY r.id DESC
                LIMIT 2
                """
                ),
                {"ref": ref, "urgent_id": urgent_id},
            )
        )
        .mappings()
        .all()
    )
    if len(matches) != 1:
        return False

    req_id = int(matches[0]["id"])
    res = await session.execute(
        text(
            """
            INSERT INTO public.urgent_match_links (
                urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
            )
            VALUES (:urgent_id, :req_id, 'confirmed', 'ref_no', 100, CURRENT_TIMESTAMP)
            ON CONFLICT (urgent_request_id, request_id)
            DO UPDATE SET link_status = 'confirmed',
                          match_reason = EXCLUDED.match_reason,
                          match_score = EXCLUDED.match_score,
                          decided_at = CURRENT_TIMESTAMP
            WHERE public.urgent_match_links.link_status IN ('suggested', 'confirmed')
            """
        ),
        {"urgent_id": urgent_id, "req_id": req_id},
    )
    if int(res.rowcount or 0) == 0:
        return False

    await session.execute(
        text(
            """
            UPDATE public.urgent_match_links
            SET link_status = 'rejected', decided_at = CURRENT_TIMESTAMP
            WHERE urgent_request_id = :urgent_id
              AND request_id <> :req_id
              AND link_status = 'suggested'
            """
        ),
        {"urgent_id": urgent_id, "req_id": req_id},
    )
    await session.execute(
        text(
            """
            UPDATE public.urgent_requests
            SET match_status = 'matched',
                matched_request_id = :req_id,
                matched_at = CURRENT_TIMESTAMP,
                matched_by = NULL
            WHERE id = :urgent_id
            """
        ),
        {"req_id": req_id, "urgent_id": urgent_id},
    )
    return True


async def _get_match_candidates_in_tx(
    session: AsyncSession, urgent_id: int
) -> list[dict[str, Any]]:
    rows = (
        (
            await session.execute(
                text(
                    """
                SELECT ml.id, ml.request_id, ml.link_status, ml.match_reason, ml.match_score,
                       ml.decided_by, ml.decided_at, ml.created_at,
                       r.ref_no, r.name_th, r.name_en, r.employee_id, r.req_type, r.status AS request_status,
                       COALESCE(
                           (
                               SELECT string_agg(h.code, ', ' ORDER BY h.code)
                               FROM public.request_hospitals rh
                               JOIN public.hospitals h ON h.id = rh.hospital_id
                               WHERE rh.request_id = r.id
                           ),
                           ''
                       ) AS hospital_codes
                FROM public.urgent_match_links ml
                JOIN public.user_requests r ON r.id = ml.request_id
                WHERE ml.urgent_request_id = :urgent_id
                  AND ml.link_status IN ('suggested', 'confirmed')
                ORDER BY
                    CASE ml.link_status WHEN 'confirmed' THEN 0 ELSE 1 END,
                    ml.match_score DESC,
                    ml.id DESC
                """
                ),
                {"urgent_id": urgent_id},
            )
        )
        .mappings()
        .all()
    )
    return [
        {
            "id": int(r["id"]),
            "request_id": int(r["request_id"]),
            "ref_no": r["ref_no"],
            "name_th": r.get("name_th"),
            "name_en": r.get("name_en"),
            "employee_id": r.get("employee_id"),
            "req_type": r.get("req_type"),
            "request_status": r.get("request_status"),
            "hospital_codes": r.get("hospital_codes") or "",
            "link_status": r["link_status"],
            "match_reason": r.get("match_reason"),
            "match_score": int(r["match_score"]),
            "decided_at": _to_iso(r.get("decided_at")),
            "created_at": _to_iso(r.get("created_at")),
        }
        for r in rows
    ]


async def lookup_portal_request_by_ref_no(
    ref_no: str,
    *,
    exclude_urgent_id: int | None = None,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Looks up a portal user_request by Ref No and checks if it was already completed/matched."""
    cleaned = _clean_text(ref_no)
    if not cleaned:
        return {
            "found": False,
            "request": None,
            "already_completed": False,
            "already_matched_urgent_code": None,
        }

    await ensure_db_initialized(dsn)
    stmt = text(
        """
        SELECT r.id, r.ref_no, r.name_th, r.name_en, r.employee_id, r.req_type, r.status,
               (
                   SELECT ur.urgent_code
                   FROM public.urgent_match_links ml
                   JOIN public.urgent_requests ur ON ur.id = ml.urgent_request_id
                   WHERE ml.request_id = r.id
                     AND ml.link_status = 'confirmed'
                     AND (CAST(:exclude_id AS BIGINT) IS NULL OR ur.id <> CAST(:exclude_id AS BIGINT))
                   LIMIT 1
               ) AS matched_urgent_code
        FROM public.user_requests r
        WHERE upper(btrim(r.ref_no)) = upper(btrim(:ref_no))
        ORDER BY r.id DESC
        LIMIT 1
        """
    )

    async def _run(s: AsyncSession) -> dict[str, Any]:
        row = (
            (
                await s.execute(
                    stmt, {"exclude_id": exclude_urgent_id, "ref_no": cleaned}
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return {
                "found": False,
                "request": None,
                "already_completed": False,
                "already_matched_urgent_code": None,
            }
        return {
            "found": True,
            "request": {
                "id": int(row["id"]),
                "ref_no": row["ref_no"],
                "name_th": row.get("name_th"),
                "name_en": row.get("name_en"),
                "employee_id": row.get("employee_id"),
                "req_type": row.get("req_type"),
                "status": row.get("status"),
            },
            "already_completed": str(row.get("status") or "") == "completed",
            "already_matched_urgent_code": row.get("matched_urgent_code"),
        }

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        return await _run(s)


async def run_urgent_match_pass(
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, int]:
    """Matches unmatched/needs_review urgent_requests against user_requests."""
    await ensure_db_initialized(dsn)
    stats = {"checked": 0, "auto_matched": 0, "needs_review": 0, "new_suggestions": 0}

    async def _run(s: AsyncSession) -> dict[str, int]:
        urgent_rows = [
            dict(r)
            for r in (
                await s.execute(
                    text(
                        """
                        SELECT ur.id, ur.request_id, ur.employee_id_norm, ur.req_type, ur.match_status
                        FROM public.urgent_requests ur
                        WHERE ur.match_status IN ('unmatched', 'needs_review')
                          AND ur.status <> 'cancelled'
                          AND (
                              (ur.request_id IS NOT NULL AND btrim(ur.request_id) <> '')
                              OR (ur.employee_id_norm IS NOT NULL AND ur.employee_id_norm <> '')
                          )
                        ORDER BY ur.id ASC
                        """
                    )
                )
            )
            .mappings()
            .all()
        ]

        for ur in urgent_rows:
            urgent_id = int(ur["id"])
            request_id_text = ur.get("request_id")
            emp_norm = str(ur["employee_id_norm"] or "")
            req_type = str(ur["req_type"] or "ไม่ระบุ")
            stats["checked"] += 1

            if request_id_text and await _try_match_by_ref_no_in_tx(
                s, urgent_id, request_id_text
            ):
                stats["auto_matched"] += 1
                continue

            if not emp_norm:
                continue

            hosp_ids = [
                int(h)
                for h in (
                    await s.execute(
                        text(
                            "SELECT hospital_id FROM public.urgent_request_hospitals WHERE urgent_request_id = :urgent_id"
                        ),
                        {"urgent_id": urgent_id},
                    )
                )
                .scalars()
                .all()
            ]
            if not hosp_ids:
                continue

            candidates = [
                dict(c)
                for c in (
                    await s.execute(
                        text(
                            """
                            SELECT r.id, r.req_type
                            FROM public.user_requests r
                            WHERE regexp_replace(upper(COALESCE(r.employee_id, '')), '[^A-Z0-9]', '', 'g') = :emp_norm
                              AND EXISTS (
                                  SELECT 1
                                  FROM public.request_hospitals rh
                                  WHERE rh.request_id = r.id
                                    AND rh.hospital_id = ANY(:hosp_ids)
                              )
                              AND NOT EXISTS (
                                  SELECT 1
                                  FROM public.urgent_match_links ml_conf
                                  WHERE ml_conf.request_id = r.id
                                    AND ml_conf.link_status = 'confirmed'
                              )
                              AND NOT EXISTS (
                                  SELECT 1
                                  FROM public.urgent_match_links ml_block
                                  WHERE ml_block.urgent_request_id = :urgent_id
                                    AND ml_block.request_id = r.id
                                    AND ml_block.link_status IN ('rejected', 'unlinked')
                              )
                            ORDER BY r.created_at DESC, r.id DESC
                            """
                        ),
                        {
                            "emp_norm": emp_norm,
                            "hosp_ids": hosp_ids,
                            "urgent_id": urgent_id,
                        },
                    )
                )
                .mappings()
                .all()
            ]
            if not candidates:
                continue

            exact = [
                c
                for c in candidates
                if req_type != "ไม่ระบุ" and str(c.get("req_type") or "") == req_type
            ]

            if len(exact) == 1 and len(candidates) == 1:
                req_id = int(exact[0]["id"])
                res = await s.execute(
                    text(
                        """
                        INSERT INTO public.urgent_match_links (
                            urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
                        )
                        VALUES (:urgent_id, :req_id, 'confirmed', 'emp_id+hospital+req_type', 100, CURRENT_TIMESTAMP)
                        ON CONFLICT (urgent_request_id, request_id)
                        DO UPDATE SET link_status = 'confirmed',
                                      match_reason = EXCLUDED.match_reason,
                                      match_score = EXCLUDED.match_score,
                                      decided_at = CURRENT_TIMESTAMP
                        WHERE public.urgent_match_links.link_status = 'suggested'
                        """
                    ),
                    {"urgent_id": urgent_id, "req_id": req_id},
                )
                if int(res.rowcount or 0) > 0:
                    await s.execute(
                        text(
                            """
                            UPDATE public.urgent_requests
                            SET match_status = 'matched',
                                matched_request_id = :req_id,
                                matched_at = CURRENT_TIMESTAMP,
                                matched_by = NULL
                            WHERE id = :urgent_id
                            """
                        ),
                        {"req_id": req_id, "urgent_id": urgent_id},
                    )
                    stats["auto_matched"] += 1
            else:
                target_list = exact if exact else candidates
                added_any = False
                for c in target_list[:10]:
                    req_id = int(c["id"])
                    is_exact = (
                        req_type != "ไม่ระบุ" and str(c.get("req_type") or "") == req_type
                    )
                    reason = (
                        "emp_id+hospital+req_type" if is_exact else "emp_id+hospital"
                    )
                    score = 100 if is_exact else 70
                    ins_res = await s.execute(
                        text(
                            """
                            INSERT INTO public.urgent_match_links (
                                urgent_request_id, request_id, link_status, match_reason, match_score
                            )
                            VALUES (:urgent_id, :req_id, 'suggested', :reason, :score)
                            ON CONFLICT (urgent_request_id, request_id) DO NOTHING
                            """
                        ),
                        {
                            "urgent_id": urgent_id,
                            "req_id": req_id,
                            "reason": reason,
                            "score": score,
                        },
                    )
                    if int(ins_res.rowcount or 0) > 0:
                        added_any = True
                        stats["new_suggestions"] += 1

                await s.execute(
                    text(
                        """
                        UPDATE public.urgent_requests
                        SET match_status = 'needs_review'
                        WHERE id = :urgent_id AND match_status = 'unmatched'
                        """
                    ),
                    {"urgent_id": urgent_id},
                )
                if added_any:
                    stats["needs_review"] += 1

        return stats

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        res = await _run(s)
        await s.commit()
        return res


async def confirm_urgent_match(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any]:
        conflict = (
            await s.execute(
                text(
                    """
                    SELECT urgent_request_id FROM public.urgent_match_links
                    WHERE request_id = :request_id
                      AND link_status = 'confirmed'
                      AND urgent_request_id <> :urgent_id
                    """
                ),
                {"request_id": request_id, "urgent_id": urgent_id},
            )
        ).first()
        if conflict:
            raise ValueError(
                "This portal request is already matched to another urgent request"
            )

        await s.execute(
            text(
                """
                INSERT INTO public.urgent_match_links (
                    urgent_request_id, request_id, link_status, match_reason, match_score, decided_by, decided_at
                )
                VALUES (:urgent_id, :request_id, 'confirmed', 'manual_confirm', 100, :actor_user_id, CURRENT_TIMESTAMP)
                ON CONFLICT (urgent_request_id, request_id)
                DO UPDATE SET link_status = 'confirmed',
                              decided_by = EXCLUDED.decided_by,
                              decided_at = CURRENT_TIMESTAMP
                """
            ),
            {
                "urgent_id": urgent_id,
                "request_id": request_id,
                "actor_user_id": actor_user_id,
            },
        )
        await s.execute(
            text(
                """
                UPDATE public.urgent_match_links
                SET link_status = 'rejected', decided_by = :actor_user_id, decided_at = CURRENT_TIMESTAMP
                WHERE urgent_request_id = :urgent_id
                  AND request_id <> :request_id
                  AND link_status = 'suggested'
                """
            ),
            {
                "actor_user_id": actor_user_id,
                "urgent_id": urgent_id,
                "request_id": request_id,
            },
        )
        await s.execute(
            text(
                """
                UPDATE public.urgent_requests
                SET match_status = 'matched',
                    matched_request_id = :request_id,
                    matched_at = CURRENT_TIMESTAMP,
                    matched_by = :actor_user_id
                WHERE id = :urgent_id
                """
            ),
            {
                "request_id": request_id,
                "actor_user_id": actor_user_id,
                "urgent_id": urgent_id,
            },
        )
        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        item = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        item = await _run(s)
        await s.commit()
        return item


async def reject_urgent_match_candidate(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        await s.execute(
            text(
                """
                UPDATE public.urgent_match_links
                SET link_status = 'rejected', decided_by = :actor_user_id, decided_at = CURRENT_TIMESTAMP
                WHERE urgent_request_id = :urgent_id
                  AND request_id = :request_id
                  AND link_status = 'suggested'
                """
            ),
            {
                "actor_user_id": actor_user_id,
                "urgent_id": urgent_id,
                "request_id": request_id,
            },
        )
        remaining = int(
            (
                await s.execute(
                    text(
                        """
                        SELECT COUNT(*) AS cnt FROM public.urgent_match_links
                        WHERE urgent_request_id = :urgent_id AND link_status = 'suggested'
                        """
                    ),
                    {"urgent_id": urgent_id},
                )
            ).scalar_one()
        )
        if remaining == 0:
            await s.execute(
                text(
                    """
                    UPDATE public.urgent_requests
                    SET match_status = 'unmatched'
                    WHERE id = :urgent_id AND match_status = 'needs_review'
                    """
                ),
                {"urgent_id": urgent_id},
            )
        row = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        item = (await _hydrate_urgent_rows(s, [normalize_row(row)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        item = await _run(s)
        await s.commit()
        return item


async def unlink_urgent_match(
    urgent_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
    session: AsyncSession | None = None,
) -> dict[str, Any] | None:
    await ensure_db_initialized(dsn)

    async def _run(s: AsyncSession) -> dict[str, Any] | None:
        row = (
            (
                await s.execute(
                    text(
                        "SELECT matched_request_id FROM public.urgent_requests WHERE id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .first()
        )
        if not row:
            return None
        matched_req_id = row.get("matched_request_id")
        if matched_req_id is not None:
            await s.execute(
                text(
                    """
                    UPDATE public.urgent_match_links
                    SET link_status = 'unlinked', decided_by = :actor_user_id, decided_at = CURRENT_TIMESTAMP
                    WHERE urgent_request_id = :urgent_id
                      AND request_id = :matched_req_id
                      AND link_status = 'confirmed'
                    """
                ),
                {
                    "actor_user_id": actor_user_id,
                    "urgent_id": urgent_id,
                    "matched_req_id": int(matched_req_id),
                },
            )
        await s.execute(
            text(
                """
                UPDATE public.urgent_requests
                SET match_status = 'unmatched',
                    matched_request_id = NULL,
                    matched_at = NULL,
                    matched_by = NULL
                WHERE id = :urgent_id
                """
            ),
            {"urgent_id": urgent_id},
        )
        updated = (
            (
                await s.execute(
                    text(
                        f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = :id"
                    ),
                    {"id": urgent_id},
                )
            )
            .mappings()
            .one()
        )
        item = (await _hydrate_urgent_rows(s, [normalize_row(updated)]))[0]
        item["match_candidates"] = await _get_match_candidates_in_tx(s, urgent_id)
        return item

    if session is not None:
        return await _run(session)
    async with get_session_context(dsn) as s:
        item = await _run(s)
        await s.commit()
        return item
