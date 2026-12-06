"""GET /auth/google/login, GET /auth/google/callback, POST /auth/exchange."""

from __future__ import annotations

import base64
import hashlib

import jwt
import pytest

from app.auth.google import GoogleProfile
from app.security import sha256_hex
from tests.conftest import APP_REDIRECT, WEB_REDIRECT, google_redirect, query_of, sign_in_with_google


def test_login_redirects_to_google_with_pkce_and_records_attempt(client, db, fake_google):
    response = client.get(
        "/v1/auth/google/login", params={"app": "partner_app", "redirect": APP_REDIRECT}, follow_redirects=False
    )

    assert response.status_code == 302
    assert response.headers["location"].startswith("https://accounts.google.com/")
    params = query_of(response.headers["location"])
    assert params["code_challenge_method"] == "S256"

    # state is bound to this browser with an httpOnly cookie
    cookie = response.headers["set-cookie"]
    assert f"need_oauth_state={params['state']}" in cookie
    assert "HttpOnly" in cookie and "Secure" in cookie and "samesite=lax" in cookie.lower()

    row = db.execute("SELECT * FROM oauth_logins").fetchone()
    assert row["state_hash"] == sha256_hex(params["state"])  # only the hash is stored
    assert row["client_app"] == "partner_app" and row["redirect_after"] == APP_REDIRECT
    assert row["nonce"] == params["nonce"]


@pytest.mark.parametrize(
    ("app", "redirect", "status", "code"),
    [
        ("partner_app", "https://evil.example/steal", 400, "invalid_redirect"),
        ("customer_web", APP_REDIRECT, 400, "invalid_redirect"),  # allowed for another app only
        ("unknown_app", APP_REDIRECT, 422, "validation_error"),
    ],
)
def test_login_rejects_bad_app_or_redirect(client, app, redirect, status, code):
    response = client.get("/v1/auth/google/login", params={"app": app, "redirect": redirect}, follow_redirects=False)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


def test_new_user_full_flow_on_mobile(client, db, fake_google, settings):
    response = sign_in_with_google(client)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["isNewUser"] is True
    assert body["needsPhone"] is True   # Google gives no phone; required before booking
    assert body["hasPartner"] is False
    assert body["tokenType"] == "bearer"
    assert body["expiresIn"] == settings.access_token_ttl_seconds
    assert body["refreshToken"]          # mobile apps get it in the body
    assert body["user"]["email"] == "asha@gmail.com"
    assert body["user"]["fullName"] == "Asha Menon"
    assert body["user"]["phone"] is None

    claims = jwt.decode(
        body["accessToken"], settings.jwt_signing_key.get_secret_value(), algorithms=["HS256"], audience="need-api"
    )
    assert claims["sub"] == body["user"]["id"]
    assert claims["app"] == "partner_app"

    user = db.execute("SELECT * FROM users").fetchone()
    assert user["email_verified_at"] is not None and user["last_login_at"] is not None
    account = db.execute("SELECT * FROM oauth_accounts").fetchone()
    assert account["provider_user_id"] == "google-sub-1" and account["user_id"] == user["id"]
    session = db.execute("SELECT * FROM auth_sessions").fetchone()
    assert session["login_method"] == "google" and session["client_app"] == "partner_app"
    assert session["refresh_token_hash"] == sha256_hex(body["refreshToken"])

    # PKCE: the verifier sent to Google matches the challenge sent in the consent URL
    verifier = fake_google.exchanges[-1]["code_verifier"]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    assert challenge == fake_google.requests[-1]["code_challenge"]


def test_web_app_gets_refresh_token_as_cookie(client):
    response = sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT)

    assert response.status_code == 200
    assert response.json()["refreshToken"] is None
    cookie = response.headers["set-cookie"]
    assert cookie.startswith("need_refresh=")
    assert "HttpOnly" in cookie and "Secure" in cookie and "Path=/v1/auth" in cookie


def test_redirect_keeps_existing_query_params(client, db, settings, make_client):
    redirect = "https://need.test/auth/callback?next=%2Fbookings"
    app_client = make_client(settings.model_copy(update={"allowed_redirects": {"customer_web": [redirect]}}))
    location = google_redirect(app_client, app="customer_web", redirect=redirect)
    params = query_of(location)
    assert params["next"] == "/bookings" and params["code"]


def test_exchange_code_works_only_once(client):
    location = google_redirect(client)
    code = query_of(location)["code"]

    assert client.post("/v1/auth/exchange", json={"code": code}).status_code == 200
    second = client.post("/v1/auth/exchange", json={"code": code})
    assert second.status_code == 400
    assert second.json()["error"]["code"] == "invalid_code"


def test_expired_exchange_code_is_rejected(client, db):
    code = query_of(google_redirect(client))["code"]
    db.execute("UPDATE oauth_logins SET exchange_expires_at = now() - interval '1 second'")
    response = client.post("/v1/auth/exchange", json={"code": code})
    assert response.json()["error"]["code"] == "invalid_code"


def test_returning_user_is_not_new(client, db):
    first = sign_in_with_google(client).json()
    second = sign_in_with_google(client).json()
    assert second["isNewUser"] is False
    assert second["user"]["id"] == first["user"]["id"]
    assert db.execute("SELECT count(*) AS n FROM users").fetchone()["n"] == 1


def test_google_is_linked_to_existing_user_with_verified_email(client, db):
    user = db.execute(
        "INSERT INTO users (phone, phone_verified_at, email, email_verified_at, full_name) "
        "VALUES ('9876543210', now(), 'asha@gmail.com', now(), 'Asha M') RETURNING id"
    ).fetchone()

    body = sign_in_with_google(client).json()

    assert body["isNewUser"] is False
    assert body["user"]["id"] == str(user["id"])
    assert body["user"]["fullName"] == "Asha M"   # the user's own name is kept
    assert body["needsPhone"] is False


def test_google_is_not_linked_to_unverified_email(client, db):
    db.execute("INSERT INTO users (phone, phone_verified_at, email) VALUES ('9876543210', now(), 'asha@gmail.com')")
    location = google_redirect(client)
    assert query_of(location) == {"error": "account_conflict"}
    assert db.execute("SELECT count(*) AS n FROM oauth_accounts").fetchone()["n"] == 0


def test_blocked_user_cannot_sign_in(client, db):
    sign_in_with_google(client)
    db.execute("UPDATE users SET is_blocked = true")
    assert query_of(google_redirect(client)) == {"error": "account_blocked"}


def test_unverified_google_email_is_refused(client, fake_google):
    fake_google.profile = GoogleProfile("sub-2", "new@example.com", False, "New", None)
    assert query_of(google_redirect(client)) == {"error": "email_not_verified"}


def test_failed_code_exchange_returns_error_to_app(client, db, fake_google):
    fake_google.fail_with = "google_exchange_failed"
    assert query_of(google_redirect(client)) == {"error": "google_exchange_failed"}
    row = db.execute("SELECT error, callback_at FROM oauth_logins").fetchone()
    assert row["error"] == "google_exchange_failed" and row["callback_at"] is not None


def _start(client):
    login = client.get(
        "/v1/auth/google/login", params={"app": "partner_app", "redirect": APP_REDIRECT}, follow_redirects=False
    )
    return query_of(login.headers["location"])["state"]


def test_user_cancelling_at_google_returns_access_denied(client, db):
    state = _start(client)
    response = client.get(
        "/v1/auth/google/callback", params={"error": "access_denied", "state": state}, follow_redirects=False
    )
    assert response.headers["location"] == f"{APP_REDIRECT}?error=access_denied"


def test_unknown_google_error_is_not_passed_through(client):
    state = _start(client)
    response = client.get(
        "/v1/auth/google/callback", params={"error": "<script>", "state": state}, follow_redirects=False
    )
    assert query_of(response.headers["location"]) == {"error": "google_error"}


def test_callback_from_another_browser_is_refused(client):
    """Login CSRF: the state must come back to the browser that started sign-in."""
    state = _start(client)
    client.cookies.clear()
    response = client.get(
        "/v1/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False
    )
    assert query_of(response.headers["location"]) == {"error": "state_mismatch"}


def test_expired_sign_in_attempt(client, db):
    state = _start(client)
    db.execute("UPDATE oauth_logins SET created_at = now() - interval '1 hour', expires_at = now() - interval '1 minute'")
    response = client.get("/v1/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert query_of(response.headers["location"]) == {"error": "login_expired"}


@pytest.mark.parametrize("state", ["never-issued", None])
def test_unknown_state_is_rejected(client, state):
    params = {"code": "c"} | ({"state": state} if state else {})
    response = client.get("/v1/auth/google/callback", params=params, follow_redirects=False)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_state"


def test_state_cannot_be_reused(client):
    state = _start(client)
    first = client.get("/v1/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert first.status_code == 302
    client.cookies.set("need_oauth_state", state, domain="testserver", path="/v1/auth/google")
    again = client.get("/v1/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "invalid_state"
