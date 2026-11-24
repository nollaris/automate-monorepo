"""Direct unit tests for auth_service."""

from unittest.mock import patch

import pytest

from app.core.exceptions import AuthenticationError, ValidationError
from app.services import auth_service


def test_auth_service_login_invalid_credentials_raises_and_audits():
    with (
        patch("app.services.auth_service.db.authenticate_user", return_value=None),
        patch("app.services.auth_service.db.record_audit_log") as mock_audit,
    ):
        with pytest.raises(AuthenticationError):
            auth_service.login_user("alice", "wrong", client_ip="127.0.0.1")

        mock_audit.assert_called_once()
        assert mock_audit.call_args.kwargs["action"] == "AUTH_LOGIN_FAILED"


def test_auth_service_refresh_reuse_revokes_session():
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={"user_id": 1, "sid": "sid-1"},
        ),
        patch(
            "app.services.auth_service.db.get_refresh_token",
            return_value={"id": 10, "session_id": "sid-1", "revoked_at": "2026-01-01"},
        ),
        patch("app.services.auth_service.db.revoke_session") as mock_revoke,
    ):
        with pytest.raises(AuthenticationError):
            auth_service.refresh_session_tokens("fake-token")

        mock_revoke.assert_called_once_with("sid-1")


def test_auth_service_change_password_validation():
    user = {"id": 1, "username": "u", "role": "operator"}
    with pytest.raises(ValidationError, match="at least 8"):
        auth_service.change_user_password(user, "short", "short")
    with pytest.raises(ValidationError, match="do not match"):
        auth_service.change_user_password(user, "longpass1", "longpass2")
