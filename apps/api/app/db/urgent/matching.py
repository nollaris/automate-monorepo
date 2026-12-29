"""Portal request matching and candidate review operations for urgent requests."""

from __future__ import annotations

import logging
from typing import Any

import psycopg

from ..common import _clean_text
from ..connection import ensure_db_initialized, get_db_connection
from .hydration import _base_select_columns, _hydrate_urgent_rows, _to_iso

logger = logging.getLogger(__name__)


def _try_match_by_ref_no_in_tx(
    cursor: psycopg.Cursor[Any],
    urgent_id: int,
    request_id_text: str | None,
) -> bool:
    """Attempts to auto-link an urgent request to a portal user_request by exact ref_no."""
    ref = _clean_text(request_id_text)
    if not ref:
        return False

    cursor.execute(
        """
        SELECT r.id
        FROM public.user_requests r
        WHERE upper(btrim(r.ref_no)) = upper(btrim(%s))
          AND NOT EXISTS (
              SELECT 1
              FROM public.urgent_match_links ml_conf
              WHERE ml_conf.request_id = r.id
                AND ml_conf.link_status = 'confirmed'
                AND ml_conf.urgent_request_id <> %s
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.urgent_match_links ml_block
              WHERE ml_block.urgent_request_id = %s
                AND ml_block.request_id = r.id
                AND ml_block.link_status IN ('rejected', 'unlinked')
          )
        ORDER BY r.id DESC
        LIMIT 2
        """,
        (ref, urgent_id, urgent_id),
    )
    matches = cursor.fetchall()
    if len(matches) != 1:
        return False

    req_id = int(matches[0]["id"])
    cursor.execute(
        """
        INSERT INTO public.urgent_match_links (
            urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
        )
        VALUES (%s, %s, 'confirmed', 'ref_no', 100, CURRENT_TIMESTAMP)
        ON CONFLICT (urgent_request_id, request_id)
        DO UPDATE SET link_status = 'confirmed',
                      match_reason = EXCLUDED.match_reason,
                      match_score = EXCLUDED.match_score,
                      decided_at = CURRENT_TIMESTAMP
        WHERE public.urgent_match_links.link_status IN ('suggested', 'confirmed')
        """,
        (urgent_id, req_id),
    )
    if cursor.rowcount == 0:
        return False

    cursor.execute(
        """
        UPDATE public.urgent_match_links
        SET link_status = 'rejected', decided_at = CURRENT_TIMESTAMP
        WHERE urgent_request_id = %s
          AND request_id <> %s
          AND link_status = 'suggested'
        """,
        (urgent_id, req_id),
    )
    cursor.execute(
        """
        UPDATE public.urgent_requests
        SET match_status = 'matched',
            matched_request_id = %s,
            matched_at = CURRENT_TIMESTAMP,
            matched_by = NULL
        WHERE id = %s
        """,
        (req_id, urgent_id),
    )
    return True


def _get_match_candidates_in_tx(
    cursor: psycopg.Cursor[Any], urgent_id: int
) -> list[dict[str, Any]]:
    cursor.execute(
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
        WHERE ml.urgent_request_id = %s
          AND ml.link_status IN ('suggested', 'confirmed')
        ORDER BY
            CASE ml.link_status WHEN 'confirmed' THEN 0 ELSE 1 END,
            ml.match_score DESC,
            ml.id DESC
        """,
        (urgent_id,),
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
        for r in cursor.fetchall()
    ]


def lookup_portal_request_by_ref_no(
    ref_no: str,
    *,
    exclude_urgent_id: int | None = None,
    dsn: str | None = None,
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

    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT r.id, r.ref_no, r.name_th, r.name_en, r.employee_id, r.req_type, r.status,
                   (
                       SELECT ur.urgent_code
                       FROM public.urgent_match_links ml
                       JOIN public.urgent_requests ur ON ur.id = ml.urgent_request_id
                       WHERE ml.request_id = r.id
                         AND ml.link_status = 'confirmed'
                         AND (%s::BIGINT IS NULL OR ur.id <> %s::BIGINT)
                       LIMIT 1
                   ) AS matched_urgent_code
            FROM public.user_requests r
            WHERE upper(btrim(r.ref_no)) = upper(btrim(%s))
            ORDER BY r.id DESC
            LIMIT 1
            """,
            (exclude_urgent_id, exclude_urgent_id, cleaned),
        )
        row = cursor.fetchone()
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
    finally:
        conn.close()


def run_urgent_match_pass(*, dsn: str | None = None) -> dict[str, int]:
    """
    Matches unmatched/needs_review urgent_requests against user_requests using:
      - Ref No (score 100): exact case-insensitive match of urgent_requests.request_id = user_requests.ref_no
      - Exact (score 100): employee_id_norm + shared hospital_id + matching req_type (not 'ไม่ระบุ')
      - Partial (score 70): employee_id_norm + shared hospital_id (different or unspecified req_type)

    Idempotent:
      - Never touches confirmed, rejected, or unlinked pairs in urgent_match_links
      - Never matches a user_request that is already confirmed on another urgent request
    """
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    stats = {"checked": 0, "auto_matched": 0, "needs_review": 0, "new_suggestions": 0}
    try:
        cursor = conn.cursor()
        cursor.execute(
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
        urgent_rows = [dict(r) for r in cursor.fetchall()]

        for ur in urgent_rows:
            urgent_id = int(ur["id"])
            request_id_text = ur.get("request_id")
            emp_norm = str(ur["employee_id_norm"] or "")
            req_type = str(ur["req_type"] or "ไม่ระบุ")
            stats["checked"] += 1

            # Priority 1: Exact match by request_id (Ref No)
            if request_id_text and _try_match_by_ref_no_in_tx(
                cursor, urgent_id, request_id_text
            ):
                stats["auto_matched"] += 1
                continue

            if not emp_norm:
                continue

            cursor.execute(
                "SELECT hospital_id FROM public.urgent_request_hospitals WHERE urgent_request_id = %s",
                (urgent_id,),
            )
            hosp_ids = [int(h["hospital_id"]) for h in cursor.fetchall()]
            if not hosp_ids:
                continue

            # Find eligible portal requests sharing employee_id_norm & at least one hospital
            cursor.execute(
                """
                SELECT r.id, r.req_type
                FROM public.user_requests r
                WHERE regexp_replace(upper(COALESCE(r.employee_id, '')), '[^A-Z0-9]', '', 'g') = %s
                  AND EXISTS (
                      SELECT 1
                      FROM public.request_hospitals rh
                      WHERE rh.request_id = r.id
                        AND rh.hospital_id = ANY(%s)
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
                      WHERE ml_block.urgent_request_id = %s
                        AND ml_block.request_id = r.id
                        AND ml_block.link_status IN ('rejected', 'unlinked')
                  )
                ORDER BY r.created_at DESC, r.id DESC
                """,
                (emp_norm, hosp_ids, urgent_id),
            )
            candidates = [dict(c) for c in cursor.fetchall()]
            if not candidates:
                continue

            exact = [
                c
                for c in candidates
                if req_type != "ไม่ระบุ" and str(c.get("req_type") or "") == req_type
            ]

            if len(exact) == 1 and len(candidates) == 1:
                req_id = int(exact[0]["id"])
                cursor.execute(
                    """
                    INSERT INTO public.urgent_match_links (
                        urgent_request_id, request_id, link_status, match_reason, match_score, decided_at
                    )
                    VALUES (%s, %s, 'confirmed', 'emp_id+hospital+req_type', 100, CURRENT_TIMESTAMP)
                    ON CONFLICT (urgent_request_id, request_id)
                    DO UPDATE SET link_status = 'confirmed',
                                  match_reason = EXCLUDED.match_reason,
                                  match_score = EXCLUDED.match_score,
                                  decided_at = CURRENT_TIMESTAMP
                    WHERE public.urgent_match_links.link_status = 'suggested'
                    """,
                    (urgent_id, req_id),
                )
                if cursor.rowcount > 0:
                    cursor.execute(
                        """
                        UPDATE public.urgent_requests
                        SET match_status = 'matched',
                            matched_request_id = %s,
                            matched_at = CURRENT_TIMESTAMP,
                            matched_by = NULL
                        WHERE id = %s
                        """,
                        (req_id, urgent_id),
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
                    cursor.execute(
                        """
                        INSERT INTO public.urgent_match_links (
                            urgent_request_id, request_id, link_status, match_reason, match_score
                        )
                        VALUES (%s, %s, 'suggested', %s, %s)
                        ON CONFLICT (urgent_request_id, request_id) DO NOTHING
                        """,
                        (urgent_id, req_id, reason, score),
                    )
                    if cursor.rowcount > 0:
                        added_any = True
                        stats["new_suggestions"] += 1

                cursor.execute(
                    """
                    UPDATE public.urgent_requests
                    SET match_status = 'needs_review'
                    WHERE id = %s AND match_status = 'unmatched'
                    """,
                    (urgent_id,),
                )
                if added_any:
                    stats["needs_review"] += 1

        conn.commit()
        return stats
    finally:
        conn.close()


def confirm_urgent_match(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any]:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        # Reject conflicting existing link check via unique index / explicit check
        cursor.execute(
            """
            SELECT urgent_request_id FROM public.urgent_match_links
            WHERE request_id = %s AND link_status = 'confirmed' AND urgent_request_id <> %s
            """,
            (request_id, urgent_id),
        )
        if cursor.fetchone():
            raise ValueError(
                "This portal request is already matched to another urgent request"
            )

        cursor.execute(
            """
            INSERT INTO public.urgent_match_links (
                urgent_request_id, request_id, link_status, match_reason, match_score, decided_by, decided_at
            )
            VALUES (%s, %s, 'confirmed', 'manual_confirm', 100, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (urgent_request_id, request_id)
            DO UPDATE SET link_status = 'confirmed',
                          decided_by = EXCLUDED.decided_by,
                          decided_at = CURRENT_TIMESTAMP
            """,
            (urgent_id, request_id, actor_user_id),
        )
        # Clear any other suggested links for this urgent request
        cursor.execute(
            """
            UPDATE public.urgent_match_links
            SET link_status = 'rejected', decided_by = %s, decided_at = CURRENT_TIMESTAMP
            WHERE urgent_request_id = %s
              AND request_id <> %s
              AND link_status = 'suggested'
            """,
            (actor_user_id, urgent_id, request_id),
        )
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET match_status = 'matched',
                matched_request_id = %s,
                matched_at = CURRENT_TIMESTAMP,
                matched_by = %s
            WHERE id = %s
            """,
            (request_id, actor_user_id, urgent_id),
        )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def reject_urgent_match_candidate(
    urgent_id: int,
    request_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE public.urgent_match_links
            SET link_status = 'rejected', decided_by = %s, decided_at = CURRENT_TIMESTAMP
            WHERE urgent_request_id = %s AND request_id = %s AND link_status = 'suggested'
            """,
            (actor_user_id, urgent_id, request_id),
        )
        # Recompute match_status if no suggested left
        cursor.execute(
            """
            SELECT COUNT(*) AS cnt FROM public.urgent_match_links
            WHERE urgent_request_id = %s AND link_status = 'suggested'
            """,
            (urgent_id,),
        )
        remaining = int(cursor.fetchone()["cnt"])
        if remaining == 0:
            cursor.execute(
                """
                UPDATE public.urgent_requests
                SET match_status = 'unmatched'
                WHERE id = %s AND match_status = 'needs_review'
                """,
                (urgent_id,),
            )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        item = _hydrate_urgent_rows(cursor, [dict(row)])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()


def unlink_urgent_match(
    urgent_id: int,
    actor_user_id: int | None,
    *,
    dsn: str | None = None,
) -> dict[str, Any] | None:
    ensure_db_initialized(dsn)
    conn = get_db_connection(dsn)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT matched_request_id FROM public.urgent_requests WHERE id = %s",
            (urgent_id,),
        )
        row = cursor.fetchone()
        if not row:
            return None
        matched_req_id = row.get("matched_request_id")
        if matched_req_id is not None:
            cursor.execute(
                """
                UPDATE public.urgent_match_links
                SET link_status = 'unlinked', decided_by = %s, decided_at = CURRENT_TIMESTAMP
                WHERE urgent_request_id = %s AND request_id = %s AND link_status = 'confirmed'
                """,
                (actor_user_id, urgent_id, int(matched_req_id)),
            )
        cursor.execute(
            """
            UPDATE public.urgent_requests
            SET match_status = 'unmatched',
                matched_request_id = NULL,
                matched_at = NULL,
                matched_by = NULL
            WHERE id = %s
            """,
            (urgent_id,),
        )
        cursor.execute(
            f"SELECT {_base_select_columns()} FROM public.urgent_requests ur WHERE ur.id = %s",
            (urgent_id,),
        )
        item = _hydrate_urgent_rows(cursor, [dict(cursor.fetchone())])[0]
        item["match_candidates"] = _get_match_candidates_in_tx(cursor, urgent_id)
        conn.commit()
        return item
    finally:
        conn.close()
