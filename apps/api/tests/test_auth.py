from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_login_sets_cookies_with_root_path():
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert "access_token" in data
    assert "refresh_token" in data

    # Check cookies
    cookies = res.cookies
    assert "access_token" in cookies
    assert "refresh_token" in cookies

    # Check raw Set-Cookie headers for Path=/
    set_cookies = res.headers.get_list("set-cookie")
    refresh_cookie = next((c for c in set_cookies if "refresh_token=" in c), None)
    assert refresh_cookie is not None
    assert "path=/" in refresh_cookie.lower()
    assert "path=/api/v1/auth" not in refresh_cookie.lower()


def test_refresh_token_via_cookie():
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert login_res.status_code == 200

    # Call refresh using cookies stored in client
    refresh_res = client.post("/api/v1/auth/refresh")
    assert refresh_res.status_code == 200
    data = refresh_res.json()["data"]
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["user"]["username"] == "operator"


def test_refresh_token_via_json_body():
    # Login to get a valid refresh token
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert login_res.status_code == 200
    refresh_token = login_res.json()["data"]["refresh_token"]

    # Fresh client without cookies
    clean_client = TestClient(app)
    refresh_res = clean_client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert refresh_res.status_code == 200
    data = refresh_res.json()["data"]
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["user"]["username"] == "operator"


def test_refresh_token_missing_fails():
    clean_client = TestClient(app)
    res = clean_client.post("/api/v1/auth/refresh")
    assert res.status_code == 401
    body = res.json()
    assert body["success"] is False
    assert body["error"]["code"] == "UNAUTHORIZED"
    assert "Refresh token not found" in body["error"]["message"]


def test_logout_deletes_both_cookies_with_root_path():
    res = client.post("/api/v1/auth/logout")
    assert res.status_code == 200
    set_cookies = res.headers.get_list("set-cookie")
    refresh_cookie = next((c for c in set_cookies if "refresh_token=" in c), None)
    assert refresh_cookie is not None
    assert "path=/" in refresh_cookie.lower()

