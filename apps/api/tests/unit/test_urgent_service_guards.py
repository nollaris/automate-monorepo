"""Pure unit characterization tests for urgent_service existence and write-access guards."""

from unittest.mock import patch

import pytest

from app.core.exceptions import AuthorizationError, NotFoundError
from app.services import urgent_service


def test_update_urgent_raises_not_found_when_missing():
    with patch(
        "app.services.urgent_service.urgent_db.get_urgent_request_by_id",
        return_value=None,
    ):
        with pytest.raises(NotFoundError):
            urgent_service.update_urgent(
                999, {"name_th": "x"}, {"id": 1, "role": "admin", "username": "admin"}
            )


def test_update_urgent_denies_audit_role():
    with patch(
        "app.services.urgent_service.urgent_db.get_urgent_request_by_id",
        return_value={"id": 1, "urgent_code": "URG-1", "status": "pending"},
    ):
        with pytest.raises(AuthorizationError):
            urgent_service.update_urgent(
                1, {"name_th": "x"}, {"id": 3, "role": "audit", "username": "audit"}
            )


def test_change_status_denies_unassigned_operator():
    with (
        patch(
            "app.services.urgent_service.urgent_db.get_urgent_request_by_id",
            return_value={"id": 1, "urgent_code": "URG-1", "status": "pending"},
        ),
        patch(
            "app.services.urgent_service.urgent_db.user_can_access_urgent_request",
            return_value=False,
        ),
    ):
        with pytest.raises(AuthorizationError):
            urgent_service.change_status(
                1, "in_progress", {"id": 2, "role": "operator", "username": "op"}
            )
