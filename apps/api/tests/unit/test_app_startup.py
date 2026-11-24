"""Tests for centralized settings caching and deterministic app factory."""

from fastapi.testclient import TestClient

from app import config as compat_config
from app.core.config import Settings, get_settings
from app.main import create_app


def test_settings_instance_is_cached_and_reexported():
    assert get_settings() is get_settings()
    assert compat_config.settings is get_settings()


def test_create_app_is_deterministic_with_explicit_settings():
    custom = Settings(
        SECRET_KEY="x" * 32,
        DATABASE_URL="postgresql://user:pass@localhost:5432/custom_db",
        NEXT_PUBLIC_URL="https://app.example.com/",
    )
    app_a = create_app(settings=custom)
    app_b = create_app(settings=custom)

    assert app_a is not app_b
    assert app_a.state.settings is custom
    assert app_b.state.settings is custom

    client = TestClient(app_a)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "api"}

    cors_res = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert (
        cors_res.headers.get("access-control-allow-origin") == "https://app.example.com"
    )
