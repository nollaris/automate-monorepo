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


def test_logout_revokes_session_and_blocks_api():
    login_client = TestClient(app)
    login_res = login_client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert login_res.status_code == 200
    access_token = login_res.json()["data"]["access_token"]
    refresh_token = login_res.json()["data"]["refresh_token"]

    # Access protected /me endpoint -> should succeed
    me_res = login_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"}
    )
    assert me_res.status_code == 200

    # Logout
    logout_res = login_client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"refresh_token": refresh_token},
    )
    assert logout_res.status_code == 200

    # Verify cookies have max-age=0
    set_cookies = logout_res.headers.get_list("set-cookie")
    assert any("max-age=0" in c.lower() for c in set_cookies)

    # Now attempt to access /me with the same access_token -> MUST be 401
    me_after = login_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"}
    )
    assert me_after.status_code == 401
    assert "revoked" in me_after.json()["error"]["message"].lower()

    # Attempt to refresh with that session's refresh token -> MUST be 401
    clean_client = TestClient(app)
    ref_after = clean_client.post(
        "/api/v1/auth/refresh", json={"refresh_token": refresh_token}
    )
    assert ref_after.status_code == 401


def test_refresh_token_rotation_and_reuse_detection():
    login_client = TestClient(app)
    login_res = login_client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert login_res.status_code == 200
    rt1 = login_res.json()["data"]["refresh_token"]

    # 1st Refresh with RT1 -> succeeds and issues RT2
    ref_client1 = TestClient(app)
    ref_res1 = ref_client1.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert ref_res1.status_code == 200
    rt2 = ref_res1.json()["data"]["refresh_token"]
    assert rt2 != rt1

    # 2nd Refresh with RT1 again -> REUSE DETECTED!
    ref_client2 = TestClient(app)
    reuse_res = ref_client2.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert reuse_res.status_code == 401
    assert "revoked" in reuse_res.json()["error"]["message"].lower()

    # Verify that entire session was revoked by trying RT2 -> MUST be 401
    ref_client3 = TestClient(app)
    rt2_res = ref_client3.post("/api/v1/auth/refresh", json={"refresh_token": rt2})
    assert rt2_res.status_code == 401


def test_refresh_invalid_jwt_clears_auth_cookies():
    bad_client = TestClient(app)
    res = bad_client.post(
        "/api/v1/auth/refresh",
        cookies={"access_token": "old-access", "refresh_token": "not-a-valid-jwt"},
    )
    assert res.status_code == 401
    set_cookies = res.headers.get_list("set-cookie")
    assert any("access_token=" in c and "max-age=0" in c.lower() for c in set_cookies)
    assert any("refresh_token=" in c and "max-age=0" in c.lower() for c in set_cookies)


def test_refresh_concurrent_same_token_only_one_succeeds():
    from concurrent.futures import ThreadPoolExecutor

    login_client = TestClient(app)
    login_res = login_client.post(
        "/api/v1/auth/login",
        json={"username": "operator", "password": "Operator@Automate2026"},
    )
    assert login_res.status_code == 200
    rt1 = login_res.json()["data"]["refresh_token"]

    def _call_refresh():
        c = TestClient(app)
        return c.post("/api/v1/auth/refresh", json={"refresh_token": rt1})

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: _call_refresh(), range(2)))

    statuses = sorted(r.status_code for r in results)
    assert statuses == [200, 401]
