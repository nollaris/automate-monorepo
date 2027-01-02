"""Sync & name pattern validation, ReDoS protection, and DB-backed matching engine."""

from __future__ import annotations

import re
import re._parser as sre_parse
import time
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from ...core.exceptions import ValidationError
from ...db.common import ACCOUNT_TYPE_KEY_MAP, VALID_REQ_TYPES

MAX_PATTERN_LENGTH = 256
REGEX_PROBE_TIMEOUT_SECONDS = 0.05

VALID_PATTERN_TYPES: tuple[str, ...] = (
    "ref_no_allow",
    "ref_no_extract",
    "block_marker",
    "request_type",
    "infra_system",
    "hospital_checkbox_prefix",
    "thai_name_prefix",
    "html_stop_word",
    "hospital_name_prefix",
    "adscript_multisite_prefix",
)

REQUIRED_PATTERN_TYPES: tuple[str, ...] = (
    "ref_no_allow",
    "ref_no_extract",
    "block_marker",
    "request_type",
    "infra_system",
    "hospital_checkbox_prefix",
    "hospital_name_prefix",
)

VALID_MATCH_MODES: tuple[str, ...] = ("prefix", "contains", "exact", "regex")
VALID_STOP_WORD_SCOPES: tuple[str, ...] = ("general", "name_th", "name_en")
VALID_REQUEST_TYPE_TARGETS: tuple[str, ...] = tuple(
    t for t in VALID_REQ_TYPES if t != "ไม่ระบุ"
)
VALID_INFRA_SYSTEM_TARGETS: tuple[str, ...] = tuple(ACCOUNT_TYPE_KEY_MAP.values())

_REDOS_PROBES: tuple[str, ...] = (
    "a" * 35 + "!",
    "A" * 35 + "!",
    "0" * 35 + "!",
    "ab" * 18 + "!",
    "a1" * 18 + "!",
    " " * 35 + "!",
    "ก" * 35 + "!",
    "ITUPT1-26-00001" + "a" * 20 + "!",
)


class SyncPatternConfigError(RuntimeError):
    """Raised when required sync patterns cannot be loaded or are empty/invalid."""


def _ast_has_quantifier(subpattern: Any) -> bool:
    """Returns True if an AST node contains any variable-length quantifier."""
    for op, av in subpattern:
        if op in (
            sre_parse.MAX_REPEAT,
            sre_parse.MIN_REPEAT,
            sre_parse.POSSESSIVE_REPEAT,
        ):
            min_r, max_r, inner = av
            if max_r != min_r:
                return True
            if _ast_has_quantifier(inner):
                return True
        elif op == sre_parse.SUBPATTERN:
            if _ast_has_quantifier(av[3]):
                return True
        elif op == sre_parse.BRANCH:
            if any(_ast_has_quantifier(branch) for branch in av[1]):
                return True
        elif op == sre_parse.ASSERT or op == sre_parse.ASSERT_NOT:
            if _ast_has_quantifier(av[1]):
                return True
    return False


def _ast_has_backref(subpattern: Any) -> bool:
    for op, av in subpattern:
        if op == sre_parse.GROUPREF or op == sre_parse.GROUPREF_EXISTS:
            return True
        if op in (
            sre_parse.MAX_REPEAT,
            sre_parse.MIN_REPEAT,
            sre_parse.POSSESSIVE_REPEAT,
        ):
            if _ast_has_backref(av[2]):
                return True
        elif op == sre_parse.SUBPATTERN:
            if _ast_has_backref(av[3]):
                return True
        elif op == sre_parse.BRANCH:
            if any(_ast_has_backref(branch) for branch in av[1]):
                return True
    return False


def _check_branch_overlap(branches: Sequence[Any]) -> bool:
    """Conservative check for quantified alternations that can backtrack catastrophically."""
    if len(branches) < 2:
        return False
    seen_heads: list[str] = []
    for branch in branches:
        if not branch:
            return True
        op, av = branch[0]
        if op == sre_parse.ANY:
            return True
        if op == sre_parse.IN:
            token = f"IN:{av}"
        elif op == sre_parse.LITERAL:
            token = f"LIT:{chr(av).casefold()}"
        else:
            token = f"OP:{op}:{av}"
        if token in seen_heads:
            return True
        seen_heads.append(token)
    return False


def _inspect_ast_for_redos(subpattern: Any, pattern_str: str) -> None:
    """Walks Python regex AST to reject patterns prone to catastrophic backtracking."""
    for op, av in subpattern:
        if op in (
            sre_parse.MAX_REPEAT,
            sre_parse.MIN_REPEAT,
            sre_parse.POSSESSIVE_REPEAT,
        ):
            min_r, max_r, inner = av
            is_unbounded_or_wide = max_r == sre_parse.MAXREPEAT or (
                max_r - min_r >= 2 and max_r > 1
            )
            if max_r != min_r and max_r > 1:
                if _ast_has_quantifier(inner):
                    raise ValidationError(
                        f"Unsafe regex pattern '{pattern_str}': nested quantifiers can cause ReDoS"
                    )
                if _ast_has_backref(inner):
                    raise ValidationError(
                        f"Unsafe regex pattern '{pattern_str}': backreference inside repetition is not allowed"
                    )
            if is_unbounded_or_wide:
                for inner_op, inner_av in inner:
                    if inner_op == sre_parse.BRANCH and _check_branch_overlap(
                        inner_av[1]
                    ):
                        raise ValidationError(
                            f"Unsafe regex pattern '{pattern_str}': quantified overlapping alternation can cause ReDoS"
                        )
                    if inner_op == sre_parse.SUBPATTERN:
                        for sub_op, sub_av in inner_av[3]:
                            if sub_op == sre_parse.BRANCH and _check_branch_overlap(
                                sub_av[1]
                            ):
                                raise ValidationError(
                                    f"Unsafe regex pattern '{pattern_str}': quantified overlapping alternation can cause ReDoS"
                                )
            _inspect_ast_for_redos(inner, pattern_str)
        elif op == sre_parse.SUBPATTERN:
            _inspect_ast_for_redos(av[3], pattern_str)
        elif op == sre_parse.BRANCH:
            for branch in av[1]:
                _inspect_ast_for_redos(branch, pattern_str)
        elif op == sre_parse.ASSERT or op == sre_parse.ASSERT_NOT:
            _inspect_ast_for_redos(av[1], pattern_str)


def validate_regex_safe(pattern: str) -> re.Pattern[str]:
    """Compiles a regex and rejects invalid syntax or ReDoS-prone constructs."""
    clean = (pattern or "").strip()
    if not clean:
        raise ValidationError("Regex pattern must not be empty")
    if len(clean) > MAX_PATTERN_LENGTH:
        raise ValidationError(
            f"Regex pattern length must not exceed {MAX_PATTERN_LENGTH} characters"
        )
    try:
        parsed = sre_parse.parse(clean)
    except re.error as exc:
        raise ValidationError(f"Invalid regex pattern '{clean}': {exc}") from exc

    _inspect_ast_for_redos(parsed, clean)

    try:
        compiled = re.compile(clean, re.IGNORECASE)
    except re.error as exc:
        raise ValidationError(f"Invalid regex pattern '{clean}': {exc}") from exc

    # Bounded runtime probe against adversarial strings
    for probe in _REDOS_PROBES:
        start = time.perf_counter()
        compiled.search(probe)
        elapsed = time.perf_counter() - start
        if elapsed > REGEX_PROBE_TIMEOUT_SECONDS:
            raise ValidationError(
                f"Unsafe regex pattern '{clean}': exceeded execution time budget during safety check"
            )

    return compiled


def validate_sync_pattern(
    *,
    pattern_type: str,
    pattern_value: str,
    match_mode: str,
    target_value: str | None = None,
) -> tuple[str, str, str, str | None]:
    """Validates sync pattern fields and compiles regex if match_mode == 'regex'."""
    p_type = (pattern_type or "").strip()
    p_val = (pattern_value or "").strip()
    p_mode = (match_mode or "").strip().lower()
    p_target = (target_value or "").strip() or None

    if p_type not in VALID_PATTERN_TYPES:
        raise ValidationError(
            f"pattern_type must be one of: {', '.join(VALID_PATTERN_TYPES)}"
        )
    if p_mode not in VALID_MATCH_MODES:
        raise ValidationError(
            f"match_mode must be one of: {', '.join(VALID_MATCH_MODES)}"
        )
    if not p_val:
        raise ValidationError("pattern_value must not be empty")
    if len(p_val) > MAX_PATTERN_LENGTH:
        raise ValidationError(
            f"pattern_value must not exceed {MAX_PATTERN_LENGTH} characters"
        )

    if p_type == "request_type":
        if not p_target or p_target not in VALID_REQUEST_TYPE_TARGETS:
            raise ValidationError(
                f"request_type target_value must be one of: {', '.join(VALID_REQUEST_TYPE_TARGETS)}"
            )
    elif p_type == "infra_system":
        if not p_target or p_target not in VALID_INFRA_SYSTEM_TARGETS:
            raise ValidationError(
                f"infra_system target_value must be one of: {', '.join(VALID_INFRA_SYSTEM_TARGETS)}"
            )
    elif p_type == "html_stop_word":
        if not p_target or p_target not in VALID_STOP_WORD_SCOPES:
            raise ValidationError(
                f"html_stop_word target_value must be one of: {', '.join(VALID_STOP_WORD_SCOPES)}"
            )
    elif p_type == "adscript_multisite_prefix":
        if not p_target:
            raise ValidationError(
                "adscript_multisite_prefix requires a non-empty target_value (office code)"
            )
    else:
        p_target = None

    if p_mode == "regex":
        validate_regex_safe(p_val)

    return p_type, p_val, p_mode, p_target


@dataclass(frozen=True)
class CompiledSyncPattern:
    id: int
    pattern_type: str
    pattern_value: str
    match_mode: str
    target_value: str | None
    sort_order: int
    compiled_regex: re.Pattern[str] | None = None

    def match_text(self, text: str) -> str | None:
        """Returns matched substring if `text` satisfies this pattern, else None."""
        if not text:
            return None
        val = self.pattern_value
        if self.match_mode == "exact":
            if text.strip().casefold() == val.casefold():
                return text.strip()
            return None
        if self.match_mode == "prefix":
            stripped = text.strip()
            if stripped.casefold().startswith(val.casefold()):
                return stripped[: len(val)]
            return None
        if self.match_mode == "contains":
            idx = text.casefold().find(val.casefold())
            if idx != -1:
                return text[idx : idx + len(val)]
            return None
        if self.match_mode == "regex" and self.compiled_regex is not None:
            m = self.compiled_regex.search(text)
            return m.group(0) if m else None
        return None


class SyncPatternSet:
    """Immutable compiled snapshot of active sync patterns loaded from PostgreSQL."""

    def __init__(self, patterns: Sequence[CompiledSyncPattern]) -> None:
        ordered = sorted(patterns, key=lambda p: (p.pattern_type, p.sort_order, p.id))
        self._all: tuple[CompiledSyncPattern, ...] = tuple(ordered)
        by_type: dict[str, list[CompiledSyncPattern]] = {
            t: [] for t in VALID_PATTERN_TYPES
        }
        for p in ordered:
            by_type.setdefault(p.pattern_type, []).append(p)
        self._by_type: dict[str, tuple[CompiledSyncPattern, ...]] = {
            k: tuple(v) for k, v in by_type.items()
        }

    @classmethod
    def from_rows(cls, rows: Sequence[dict[str, Any]]) -> SyncPatternSet:
        compiled: list[CompiledSyncPattern] = []
        for row in rows:
            if not row.get("is_active", True):
                continue
            p_type = str(row["pattern_type"])
            p_val = str(row["pattern_value"]).strip()
            p_mode = str(row["match_mode"]).strip().lower()
            p_target = row.get("target_value")
            p_target_str = str(p_target).strip() if p_target else None
            regex: re.Pattern[str] | None = None
            if p_mode == "regex":
                try:
                    regex = re.compile(p_val, re.IGNORECASE)
                except re.error as exc:
                    raise SyncPatternConfigError(
                        f"Invalid regex in sync_patterns id={row.get('id')} "
                        f"({p_type}: '{p_val}'): {exc}"
                    ) from exc
            compiled.append(
                CompiledSyncPattern(
                    id=int(row.get("id") or 0),
                    pattern_type=p_type,
                    pattern_value=p_val,
                    match_mode=p_mode,
                    target_value=p_target_str,
                    sort_order=int(row.get("sort_order") or 0),
                    compiled_regex=regex,
                )
            )
        return cls(compiled)

    def get(self, pattern_type: str) -> tuple[CompiledSyncPattern, ...]:
        return self._by_type.get(pattern_type, ())

    def validate_required(
        self, required_types: Sequence[str] = REQUIRED_PATTERN_TYPES
    ) -> None:
        missing = [t for t in required_types if not self.get(t)]
        if missing:
            raise SyncPatternConfigError(
                f"Missing required active sync pattern(s): {', '.join(missing)}"
            )

    def extract_ref_no(self, text: str) -> str:
        """Extracts the first Ref No matching active ref_no_extract patterns."""
        if not text:
            return ""
        for pat in self.get("ref_no_extract"):
            matched = pat.match_text(text)
            if matched:
                return matched.strip()
        return ""

    def matches_ref_no_full(self, value: str) -> bool:
        """Returns True when the full stripped value matches a ref_no_extract pattern."""
        clean = (value or "").strip()
        if not clean:
            return False
        for pat in self.get("ref_no_extract"):
            if pat.match_mode == "regex" and pat.compiled_regex is not None:
                if pat.compiled_regex.fullmatch(clean):
                    return True
            elif pat.match_text(clean) == clean:
                return True
        return False

    def is_allowed_ref_no(self, ref_no: str | None) -> bool:
        """Returns True when ref_no is non-empty and matches an active ref_no_allow pattern."""
        if not ref_no:
            return False
        clean = str(ref_no).strip()
        if not clean or clean.upper() == "NO DATA":
            return False
        return any(
            pat.match_text(clean) is not None for pat in self.get("ref_no_allow")
        )

    def is_blocked_text(self, haystack: str) -> bool:
        """Returns True when response text matches any active block_marker pattern."""
        if not haystack:
            return False
        return any(
            pat.match_text(haystack) is not None for pat in self.get("block_marker")
        )

    def match_request_type(self, text: str, *, include_regex: bool = False) -> str:
        """Returns the canonical request type matched from text using request_type patterns."""
        if not text:
            return ""
        for pat in self.get("request_type"):
            if pat.match_mode == "regex" and not include_regex:
                continue
            if pat.target_value and pat.match_text(text) is not None:
                return pat.target_value
        return ""

    def match_request_type_with_checkmarks(self, text: str, check_regex: str) -> str:
        """Matches printable HTML checkmark + request_type regex patterns."""
        if not text:
            return ""
        for pat in self.get("request_type"):
            if not pat.target_value:
                continue
            if pat.match_mode == "regex":
                expr = rf"({check_regex})\s*{pat.pattern_value}|{pat.pattern_value}\s*({check_regex})"
            else:
                escaped = re.escape(pat.pattern_value)
                expr = rf"({check_regex})\s*{escaped}|{escaped}\s*({check_regex})"
            try:
                if re.search(expr, text, re.IGNORECASE):
                    return pat.target_value
            except re.error:
                continue
        return ""

    def match_infra_systems(self, text: str) -> list[str]:
        """Returns ordered unique canonical INFRA column names matched by text."""
        if not text:
            return []
        matched: list[str] = []
        seen: set[str] = set()
        for pat in self.get("infra_system"):
            if not pat.target_value or pat.target_value in seen:
                continue
            if pat.match_text(text) is not None:
                seen.add(pat.target_value)
                matched.append(pat.target_value)
        return matched

    def is_hospital_checkbox(self, name: str) -> bool:
        if not name:
            return False
        return any(
            pat.match_text(name) is not None
            for pat in self.get("hospital_checkbox_prefix")
        )

    @property
    def thai_name_prefixes(self) -> tuple[str, ...]:
        return tuple(p.pattern_value for p in self.get("thai_name_prefix"))

    def stop_words(self, scope: str) -> tuple[str, ...]:
        return tuple(
            p.pattern_value
            for p in self.get("html_stop_word")
            if p.target_value == scope
        )

    @property
    def hospital_name_prefixes(self) -> tuple[str, ...]:
        return tuple(p.pattern_value for p in self.get("hospital_name_prefix"))

    def test_sample(
        self,
        sample: str,
        *,
        pattern_type: str | None = None,
    ) -> list[dict[str, Any]]:
        """Tests a sample string against compiled patterns and returns all matches in order."""
        candidates = self.get(pattern_type) if pattern_type else self._all
        matches: list[dict[str, Any]] = []
        for pat in candidates:
            matched_text = pat.match_text(sample)
            if matched_text is not None:
                matches.append(
                    {
                        "id": pat.id,
                        "pattern_type": pat.pattern_type,
                        "pattern_value": pat.pattern_value,
                        "match_mode": pat.match_mode,
                        "target_value": pat.target_value,
                        "sort_order": pat.sort_order,
                        "matched_text": matched_text,
                    }
                )
        return matches


async def load_active_sync_patterns(
    *,
    dsn: str | None = None,
    require_all: bool = True,
    required_types: Sequence[str] = REQUIRED_PATTERN_TYPES,
) -> SyncPatternSet:
    """Loads active sync patterns from PostgreSQL and validates required pattern types."""
    from ...db.sync_patterns import list_active_sync_patterns

    rows = await list_active_sync_patterns(dsn=dsn)
    pattern_set = SyncPatternSet.from_rows(rows)
    if require_all:
        pattern_set.validate_required(required_types)
    return pattern_set
