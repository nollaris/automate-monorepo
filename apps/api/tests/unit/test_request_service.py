"""Direct async unit tests for request_service."""

from unittest.mock import AsyncMock, patch

import pytest

from app.core.exceptions import AuthorizationError, NotFoundError
from app.services import request_service


async def test_request_service_operator_scope_and_access_checks():
    operator = {"id": 42, "role": "operator"}
    admin = {"id": 1, "role": "admin"}

    assert await request_service.resolve_assigned_user_id(operator, "all") == 42
    assert await request_service.resolve_assigned_user_id(admin, "me") == 1
    assert await request_service.resolve_assigned_user_id(admin, "7") == 7

    with (
        patch(
            "app.services.request_service.db.is_user_assigned_to_request",
            new=AsyncMock(return_value=False),
        ),
        patch(
            "app.services.request_service.request_queries.does_user_cover_request_hospital",
            new=AsyncMock(return_value=False),
        ),
    ):
        with pytest.raises(AuthorizationError):
            await request_service.ensure_operator_can_access("REQ-1", operator)

    with patch(
        "app.services.request_service.db.get_record_by_ref_no",
        new=AsyncMock(return_value=None),
    ):
        with pytest.raises(NotFoundError):
            await request_service.get_authorized_request("REQ-MISSING", admin)
