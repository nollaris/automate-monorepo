"""Direct async unit tests for auth_service and refresh token edge cases."""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core.exceptions import AuthenticationError, ValidationError
from app.services import auth_service


class _FakeTxCtx:
    def __init__(self, tx: MagicMock) -> None:
        self._tx = tx

    async def __aenter__(self) -> MagicMock:
        return self._tx

    async def __aexit__(self, *args: object) -> bool:
        return False


def _make_tx() -> MagicMock:
    tx = MagicMock()
    tx.commit = AsyncMock()
    tx.rollback = AsyncMock()
    return tx


async def test_auth_service_login_invalid_credentials_raises_and_audits():
    with (
        patch(
            "app.services.auth_service.db.authenticate_user",
            new=AsyncMock(return_value=None),
        ),
        patch(
            "app.services.auth_service.db.record_audit_log",
            new=AsyncMock(),
        ) as mock_audit,
    ):
        with pytest.raises(AuthenticationError):
            await auth_service.login_user("alice", "wrong")

        mock_audit.assert_awaited_once()
        assert mock_audit.call_args.kwargs["action"] == "AUTH_LOGIN_FAILED"


async def test_auth_service_refresh_reuse_revokes_session_and_commits():
    tx = _make_tx()
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={"user_id": 1, "sid": "sid-1"},
        ),
        patch(
            "app.services.auth_service.get_session_context",
            return_value=_FakeTxCtx(tx),
        ),
        patch(
            "app.services.auth_service.auth_db.get_refresh_token_for_update",
            new=AsyncMock(
                return_value={
                    "id": 10,
                    "session_id": "sid-1",
                    "revoked_at": "2026-01-01T00:00:00+00:00",
                    "expires_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                }
            ),
        ),
        patch(
            "app.services.auth_service.auth_db.revoke_session",
            new=AsyncMock(),
        ) as mock_revoke,
    ):
        with pytest.raises(AuthenticationError, match="revoked"):
            await auth_service.refresh_session_tokens("fake-token")

        mock_revoke.assert_awaited_once_with("sid-1", session=tx)
        tx.commit.assert_awaited_once()


async def test_auth_service_refresh_sid_mismatch_revokes_session():
    tx = _make_tx()
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={"user_id": 1, "sid": "sid-tampered"},
        ),
        patch(
            "app.services.auth_service.get_session_context",
            return_value=_FakeTxCtx(tx),
        ),
        patch(
            "app.services.auth_service.auth_db.get_refresh_token_for_update",
            new=AsyncMock(
                return_value={
                    "id": 10,
                    "session_id": "sid-real",
                    "revoked_at": None,
                    "replaced_by_token_id": None,
                    "expires_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                }
            ),
        ),
        patch(
            "app.services.auth_service.auth_db.revoke_session",
            new=AsyncMock(),
        ) as mock_revoke,
    ):
        with pytest.raises(AuthenticationError, match="binding"):
            await auth_service.refresh_session_tokens("fake-token")

        mock_revoke.assert_awaited_once_with("sid-real", session=tx)
        tx.commit.assert_awaited_once()


async def test_auth_service_refresh_expired_rt_in_db_rejected():
    tx = _make_tx()
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={"user_id": 1, "sid": "sid-1"},
        ),
        patch(
            "app.services.auth_service.get_session_context",
            return_value=_FakeTxCtx(tx),
        ),
        patch(
            "app.services.auth_service.auth_db.get_refresh_token_for_update",
            new=AsyncMock(
                return_value={
                    "id": 10,
                    "session_id": "sid-1",
                    "revoked_at": None,
                    "replaced_by_token_id": None,
                    "expires_at": (
                        datetime.now(UTC) - timedelta(minutes=5)
                    ).isoformat(),
                }
            ),
        ),
        patch(
            "app.services.auth_service.auth_db.revoke_refresh_token",
            new=AsyncMock(),
        ) as mock_revoke_rt,
    ):
        with pytest.raises(AuthenticationError, match="expired"):
            await auth_service.refresh_session_tokens("fake-token")

        mock_revoke_rt.assert_awaited_once_with(10, session=tx)
        tx.commit.assert_awaited_once()


async def test_auth_service_refresh_expired_session_in_db_rejected():
    tx = _make_tx()
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={"user_id": 1, "sid": "sid-1"},
        ),
        patch(
            "app.services.auth_service.get_session_context",
            return_value=_FakeTxCtx(tx),
        ),
        patch(
            "app.services.auth_service.auth_db.get_refresh_token_for_update",
            new=AsyncMock(
                return_value={
                    "id": 10,
                    "session_id": "sid-1",
                    "revoked_at": None,
                    "replaced_by_token_id": None,
                    "expires_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
                }
            ),
        ),
        patch(
            "app.services.auth_service.auth_db.get_session",
            new=AsyncMock(
                return_value={
                    "id": "sid-1",
                    "status": "active",
                    "revoked_at": None,
                    "expires_at": (
                        datetime.now(UTC) - timedelta(minutes=1)
                    ).isoformat(),
                }
            ),
        ),
    ):
        with pytest.raises(AuthenticationError, match="expired"):
            await auth_service.refresh_session_tokens("fake-token")


async def test_auth_service_change_password_validation_and_revokes_other_sessions():
    user = {"id": 1, "username": "u", "role": "operator", "session_id": "sid-current"}
    with pytest.raises(ValidationError, match="at least 8"):
        await auth_service.change_user_password(user, "short", "short")
    with pytest.raises(ValidationError, match="do not match"):
        await auth_service.change_user_password(user, "longpass1", "longpass2")

    with (
        patch(
            "app.services.auth_service.db.update_user_password",
            new=AsyncMock(return_value=True),
        ),
        patch(
            "app.services.auth_service.auth_db.revoke_other_user_sessions",
            new=AsyncMock(return_value=2),
        ) as mock_revoke_others,
        patch(
            "app.services.auth_service.db.record_audit_log",
            new=AsyncMock(),
        ) as mock_audit,
    ):
        await auth_service.change_user_password(user, "NewPass123!", "NewPass123!")
        mock_revoke_others.assert_awaited_once_with(1, exclude_session_id="sid-current")
        mock_audit.assert_awaited_once()
        assert mock_audit.call_args.kwargs["details"]["revoked_other_sessions"] == 2


async def test_auth_service_logout_records_actor_in_audit_log():
    with (
        patch(
            "app.services.auth_service.verify_jwt_token",
            return_value={
                "user_id": 7,
                "username": "operator",
                "role": "operator",
                "sid": "sid-logout",
            },
        ),
        patch(
            "app.services.auth_service.db.revoke_session",
            new=AsyncMock(return_value=True),
        ) as mock_revoke,
        patch(
            "app.services.auth_service.db.record_audit_log",
            new=AsyncMock(),
        ) as mock_audit,
    ):
        await auth_service.logout_session(access_token="valid-access")
        mock_revoke.assert_awaited_once_with("sid-logout")
        mock_audit.assert_awaited_once()
        assert mock_audit.call_args.kwargs["user_id"] == 7
        assert mock_audit.call_args.kwargs["username"] == "operator"
        assert mock_audit.call_args.kwargs["role"] == "operator"
        assert mock_audit.call_args.kwargs["target_id"] == "sid-logout"


def test_refresh_rate_limit_subject_isolated_per_token():
    from starlette.requests import Request

    from app.core.rate_limit import _get_refresh_subject

    def _make_request(cookie: str = "", host: str = "127.0.0.1") -> Request:
        headers = [(b"cookie", f"refresh_token={cookie}".encode())] if cookie else []
        scope = {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/auth/refresh",
            "headers": headers,
            "client": (host, 12345),
        }
        return Request(scope)

    subj_a = _get_refresh_subject(_make_request("token-user-a"))
    subj_b = _get_refresh_subject(_make_request("token-user-b"))
    assert subj_a.startswith("rt:")
    assert subj_b.startswith("rt:")
    assert subj_a != subj_b
    assert _get_refresh_subject(_make_request("")) == "ip:127.0.0.1"
