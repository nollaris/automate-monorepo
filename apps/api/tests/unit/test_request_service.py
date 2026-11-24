"""Direct unit tests for request_service."""

from unittest.mock import patch

import pytest

from app.core.exceptions import AuthorizationError, NotFoundError
from app.services import request_service


def test_request_service_operator_scope_and_access_checks():
    operator = {"id": 42, "role": "operator"}
    admin = {"id": 1, "role": "admin"}

    assert request_service.resolve_assigned_user_id(operator, "all") == 42
    assert request_service.resolve_assigned_user_id(admin, "me") == 1
    assert request_service.resolve_assigned_user_id(admin, "7") == 7

    with patch(
        "app.services.request_service.db.is_user_assigned_to_request",
        return_value=False,
    ):
        with pytest.raises(AuthorizationError):
            request_service.ensure_operator_can_access("REQ-1", operator)

    with patch(
        "app.services.request_service.db.get_record_by_ref_no", return_value=None
    ):
        with pytest.raises(NotFoundError):
            request_service.get_authorized_request("REQ-MISSING", admin)
