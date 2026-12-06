"""POST /auth/refresh and POST /auth/logout."""

from __future__ import annotations

import jwt

from tests.conftest import WEB_REDIRECT, sign_in_with_google


def test_refresh_rotates_token_for_mobile(client, settings):
    first = sign_in_with_google(client).json()

    response = client.post("/v1/auth/refresh", json={"refreshToken": first["refreshToken"]})

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["refreshToken"] and body["refreshToken"] != first["refreshToken"]
    claims = jwt.decode(
        body["accessToken"], settings.jwt_signing_key.get_secret_value(), algorithms=["HS256"], audience="need-api"
    )
    assert claims["sub"] == first["user"]["id"]

    # the old refresh token stopped working
    old = client.post("/v1/auth/refresh", json={"refreshToken": first["refreshToken"]})
    assert old.status_code == 401 and old.json()["error"]["code"] == "invalid_refresh_token"
    # the new one works
    assert client.post("/v1/auth/refresh", json={"refreshToken": body["refreshToken"]}).status_code == 200


def test_refresh_for_web_uses_cookie(client):
    sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT)
    old_cookie = client.cookies.get("need_refresh")

    response = client.post("/v1/auth/refresh")

    assert response.status_code == 200, response.text
    assert response.json()["refreshToken"] is None
    assert client.cookies.get("need_refresh") not in (None, old_cookie)


def test_refresh_without_token(client):
    response = client.post("/v1/auth/refresh")
    assert response.status_code == 401 and response.json()["error"]["code"] == "invalid_refresh_token"


def test_refresh_rejects_expired_session(client, db):
    token = sign_in_with_google(client).json()["refreshToken"]
    db.execute("UPDATE auth_sessions SET expires_at = now() - interval '1 second'")
    assert client.post("/v1/auth/refresh", json={"refreshToken": token}).status_code == 401


def test_refresh_rejects_blocked_user(client, db):
    token = sign_in_with_google(client).json()["refreshToken"]
    db.execute("UPDATE users SET is_blocked = true")
    assert client.post("/v1/auth/refresh", json={"refreshToken": token}).status_code == 401


def test_refresh_slides_session_expiry(client, db):
    token = sign_in_with_google(client).json()["refreshToken"]
    db.execute("UPDATE auth_sessions SET expires_at = now() + interval '1 day'")
    client.post("/v1/auth/refresh", json={"refreshToken": token})
    remaining = db.execute("SELECT expires_at - now() AS left FROM auth_sessions").fetchone()["left"]
    assert remaining.days >= 29


def test_logout_revokes_session(client, db):
    token = sign_in_with_google(client).json()["refreshToken"]

    response = client.post("/v1/auth/logout", json={"refreshToken": token})

    assert response.status_code == 204
    assert db.execute("SELECT revoked_at FROM auth_sessions").fetchone()["revoked_at"] is not None
    assert client.post("/v1/auth/refresh", json={"refreshToken": token}).status_code == 401


def test_logout_for_web_clears_cookie(client):
    sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT)
    response = client.post("/v1/auth/logout")
    assert response.status_code == 204
    assert 'need_refresh=""' in response.headers["set-cookie"] or "Max-Age=0" in response.headers["set-cookie"]
    assert client.post("/v1/auth/refresh").status_code == 401


def test_logout_is_idempotent(client):
    assert client.post("/v1/auth/logout").status_code == 204
    assert client.post("/v1/auth/logout", json={"refreshToken": "not-a-real-token"}).status_code == 204


def test_logout_only_ends_that_device(client, db):
    phone_session = sign_in_with_google(client).json()["refreshToken"]
    tablet_session = sign_in_with_google(client).json()["refreshToken"]
    client.post("/v1/auth/logout", json={"refreshToken": phone_session})
    assert client.post("/v1/auth/refresh", json={"refreshToken": tablet_session}).status_code == 200


def test_cors_allows_web_app_with_credentials(client):
    response = client.options(
        "/v1/auth/refresh",
        headers={"Origin": "https://need.test", "Access-Control-Request-Method": "POST"},
    )
    assert response.headers["access-control-allow-origin"] == "https://need.test"
    assert response.headers["access-control-allow-credentials"] == "true"

    other = client.options(
        "/v1/auth/refresh",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in other.headers
