"""POST /auth/otp/send and POST /auth/otp/verify."""

from __future__ import annotations

import pytest

from tests.conftest import make_settings, sign_in_with_google

PHONE = "9876543210"


def send(client, phone=PHONE):
    return client.post("/v1/auth/otp/send", json={"phone": phone})


def verify(client, code, phone=PHONE, app="partner_app"):
    return client.post("/v1/auth/otp/verify", json={"phone": phone, "code": code, "app": app})


@pytest.mark.parametrize("raw", ["9876543210", "+91 98765 43210", "98765-43210", "09876543210", "919876543210"])
def test_send_accepts_common_phone_formats(client, db, fake_sms, settings, raw):
    response = send(client, raw)

    assert response.status_code == 202
    assert response.json() == {"expiresIn": settings.otp_ttl_seconds, "resendAfter": settings.otp_resend_cooldown_seconds}
    phone, code = fake_sms.sent[-1]
    assert phone == PHONE and len(code) == 4 and code.isdigit()
    stored = db.execute("SELECT * FROM otp_codes").fetchone()
    assert stored["phone"] == PHONE and stored["purpose"] == "login"
    assert code not in stored["code_hash"]  # only a keyed hash is stored


@pytest.mark.parametrize("raw", ["12345", "5876543210", "98765432101", "abc"])
def test_send_rejects_invalid_phone(client, raw):
    response = send(client, raw)
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "phone"


def test_resend_cooldown(client):
    assert send(client).status_code == 202
    again = send(client)
    assert again.status_code == 429
    assert again.json()["error"]["code"] == "otp_cooldown"
    assert 1 <= int(again.headers["Retry-After"]) <= 31


def test_hourly_limit_per_phone(client, db, settings):
    for minutes in range(settings.otp_max_per_phone_per_hour):
        db.execute(
            "INSERT INTO otp_codes (phone, code_hash, expires_at, created_at, consumed_at) "
            "VALUES (%s, 'x', now(), now() - make_interval(mins => %s + 2), now())",
            (PHONE, minutes),
        )
    response = send(client)
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "otp_rate_limited"


def test_hourly_limit_per_ip(make_client, database_url, db):
    settings = make_settings(database_url, otp_max_per_ip_per_hour=2, otp_resend_cooldown_seconds=0)
    client = make_client(settings, client=("203.0.113.9", 50000))
    assert send(client, "9000000001").status_code == 202
    assert send(client, "9000000002").status_code == 202
    third = send(client, "9000000003")
    assert third.status_code == 429 and third.json()["error"]["code"] == "otp_rate_limited"


def test_verify_creates_new_user(client, db, fake_sms):
    send(client)
    response = verify(client, fake_sms.last_code)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["isNewUser"] is True
    assert body["needsPhone"] is False
    assert body["user"]["phone"] == PHONE
    assert body["refreshToken"]
    session = db.execute("SELECT login_method, client_app FROM auth_sessions").fetchone()
    assert session == {"login_method": "phone_otp", "client_app": "partner_app"}


def test_code_cannot_be_used_twice(client, fake_sms):
    send(client)
    code = fake_sms.last_code
    assert verify(client, code).status_code == 200
    again = verify(client, code)
    assert again.status_code == 400 and again.json()["error"]["code"] == "otp_expired"


def test_wrong_code_counts_attempts_then_locks(client, fake_sms, settings):
    send(client)
    right = fake_sms.last_code
    wrong = "0000" if right != "0000" else "1111"

    first = verify(client, wrong)
    assert first.status_code == 400
    assert first.json()["error"] == {"code": "otp_invalid", "message": "Incorrect code", "attemptsLeft": 4}
    for _ in range(settings.otp_max_attempts - 1):
        verify(client, wrong)

    locked = verify(client, right)  # even the right code no longer works
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "otp_too_many_attempts"


def test_expired_code(client, db, fake_sms):
    send(client)
    db.execute("UPDATE otp_codes SET created_at = now() - interval '10 minutes', expires_at = now() - interval '1 minute'")
    response = verify(client, fake_sms.last_code)
    assert response.status_code == 400 and response.json()["error"]["code"] == "otp_expired"


def test_new_code_replaces_old_one(make_client, database_url, db, fake_sms):
    client = make_client(make_settings(database_url, otp_resend_cooldown_seconds=0))
    send(client)
    old = fake_sms.last_code
    send(client)
    new = fake_sms.last_code
    if old != new:
        assert verify(client, old).json()["error"]["code"] in {"otp_invalid", "otp_expired"}
    assert verify(client, new).status_code == 200


def test_verify_without_requesting_a_code(client):
    response = verify(client, "1234")
    assert response.status_code == 400 and response.json()["error"]["code"] == "otp_expired"


def test_existing_user_with_partner_signs_in(client, db, fake_sms):
    user = db.execute("INSERT INTO users (phone, phone_verified_at) VALUES (%s, now()) RETURNING id", (PHONE,)).fetchone()
    db.execute(
        """
        INSERT INTO partners (owner_user_id, provider_type, business_name, owner_name, phone, city_id, base_locality_id)
        SELECT %s, 'individual', 'Shaji Plumbing Works', 'Shaji', %s, l.city_id, l.id
          FROM localities l WHERE l.name = 'Eranhipaalam'
        """,
        (user["id"], PHONE),
    )
    send(client)
    body = verify(client, fake_sms.last_code).json()
    assert body["isNewUser"] is False
    assert body["hasPartner"] is True
    assert body["user"]["id"] == str(user["id"])


def test_google_user_can_later_sign_in_by_phone_once_verified(client, db, fake_sms):
    google_user = sign_in_with_google(client).json()["user"]
    db.execute("UPDATE users SET phone = %s, phone_verified_at = now()", (PHONE,))
    send(client)
    body = verify(client, fake_sms.last_code).json()
    assert body["user"]["id"] == google_user["id"] and body["isNewUser"] is False


def test_blocked_user_cannot_verify(client, db, fake_sms):
    db.execute("INSERT INTO users (phone, phone_verified_at, is_blocked) VALUES (%s, now(), true)", (PHONE,))
    send(client)
    response = verify(client, fake_sms.last_code)
    assert response.status_code == 403 and response.json()["error"]["code"] == "account_blocked"


def test_web_app_gets_cookie_on_otp_sign_in(client, fake_sms):
    send(client)
    response = verify(client, fake_sms.last_code, app="customer_web")
    assert response.json()["refreshToken"] is None
    assert response.headers["set-cookie"].startswith("need_refresh=")
