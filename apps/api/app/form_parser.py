"""Compatibility facade re-exporting `app.parsers.pdf_form`."""

from .parsers.pdf_form import (  # noqa: F401
    CHECK_REGEX,
    COLUMNS,
    LABEL_PATTERNS,
    detect_infra_checkboxes,
    detect_request_type,
    extract_additional_info,
    extract_page_tokens,
    extract_person_fields_from_text,
    extract_selected_hospitals,
    is_allowed_ref_no,
    is_check_symbol,
    is_empty_or_no_data,
    is_other_label,
    is_print_header_or_footer,
    is_proxy_section_text,
    normalize_thai_text,
    parse_form_pdf,
    split_requester_and_proxy_sections,
)
