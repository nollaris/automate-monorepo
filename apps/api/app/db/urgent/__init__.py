"""Database operations package for urgent requests, PDF metadata, passwords, and matching."""

from .crud import (
    create_urgent_request,
    delete_urgent_request,
    get_urgent_pdf_metadata,
    get_urgent_request_by_id,
    list_urgent_requests,
    set_urgent_pdf_metadata,
    update_urgent_request,
    update_urgent_status,
    user_can_access_urgent_request,
)
from .hydration import (
    VALID_ACCOUNT_CODES,
    VALID_URGENT_STATUSES,
    normalize_employee_id,
)
from .matching import (
    confirm_urgent_match,
    lookup_portal_request_by_ref_no,
    reject_urgent_match_candidate,
    run_urgent_match_pass,
    unlink_urgent_match,
)
from .passwords import (
    get_urgent_password_ciphertext,
    purge_expired_urgent_passwords,
    purge_urgent_password,
    set_urgent_password_ciphertext,
)

__all__ = [
    "VALID_ACCOUNT_CODES",
    "VALID_URGENT_STATUSES",
    "confirm_urgent_match",
    "create_urgent_request",
    "delete_urgent_request",
    "get_urgent_password_ciphertext",
    "get_urgent_pdf_metadata",
    "get_urgent_request_by_id",
    "list_urgent_requests",
    "lookup_portal_request_by_ref_no",
    "normalize_employee_id",
    "purge_expired_urgent_passwords",
    "purge_urgent_password",
    "reject_urgent_match_candidate",
    "run_urgent_match_pass",
    "set_urgent_password_ciphertext",
    "set_urgent_pdf_metadata",
    "unlink_urgent_match",
    "update_urgent_request",
    "update_urgent_status",
    "user_can_access_urgent_request",
]
