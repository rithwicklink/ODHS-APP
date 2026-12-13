"""/v1/partner/me and the testing-only fixed sign-in code (DEV_OTP_CODE)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from tests.conftest import make_settings
from tests.test_bookings import otp_sign_in
from tests.test_catalogue import add_partner, add_service, serve


def test_partner_me(client, db, fake_sms):
    partner = add_partner(db, 1, name="Malabar Cleaners")
    db.execute("UPDATE partners SET staff_count = 3 WHERE id = %s", (partner,))
    serve(db, partner, "West Hill", "Nadakkavu")
    db.execute("INSERT INTO partner_categories (partner_id, category_id) SELECT %s, id FROM service_categories "
               "WHERE code IN ('cleaning', 'plumbing')", (partner,))
    add_service(db, partner, "deep-clean", price=2499, minutes=180, tag="Best seller")
    add_service(db, partner, "old-one", deleted=True)
    add_service(db, partner, "paused", active=False)
    db.execute("INSERT INTO team_members (partner_id, name, phone, skill_id, is_active) "
               "SELECT %s, n, p, (SELECT id FROM service_categories WHERE code = 'cleaning'), a "
               "FROM (VALUES ('Suresh', '7200000001', true), ('Ameena', '7200000002', false)) v (n, p, a)",
               (partner,))

    body = client.get("/v1/partner/me", headers=otp_sign_in(client, fake_sms, "7111111101")).json()
    assert body["businessName"] == "Malabar Cleaners"
    assert body["providerType"] == "Agency" and body["staffCount"] == 3
    assert body["verificationStatus"] == "verified"
    assert body["city"] == "Kozhikode" and body["baseLocality"] == "Nadakkavu"
    assert body["serviceAreas"] == ["Nadakkavu", "West Hill"]
    assert body["categories"] == ["Cleaning", "Plumbing"]
    assert body["offerTimeoutMinutes"] == 15 and body["commissionRate"] == 0.15
    assert [(m["name"], m["active"], m["skill"]) for m in body["team"]] == [
        ("Suresh", True, "Cleaning"), ("Ameena", False, "Cleaning")]
    assert [(s["id"], s["active"]) for s in body["services"]] == [("deep-clean", True), ("paused", False)]
    first = body["services"][0]
    assert first["price"] == 2499 and first["duration"] == "3 hrs" and first["tag"] == "Best seller"


def test_partner_under_review_can_see_its_status(client, db, fake_sms):
    add_partner(db, 1, name="New Partner", status="pending", provider_type="individual")
    headers = otp_sign_in(client, fake_sms, "7111111101")
    body = client.get("/v1/partner/me", headers=headers).json()
    assert body["verificationStatus"] == "pending" and body["providerType"] == "Individual"
    # but no jobs yet
    assert client.get("/v1/partner/jobs", headers=headers).json()["error"]["code"] == "partner_not_verified"


def test_not_a_partner(client, fake_sms):
    response = client.get("/v1/partner/me", headers=otp_sign_in(client, fake_sms, "7111111199"))
    assert response.status_code == 404 and response.json()["error"]["code"] == "not_a_partner"


def test_partner_me_needs_sign_in(client):
    assert client.get("/v1/partner/me").status_code == 401


# --- DEV_OTP_CODE -----------------------------------------------------------------


def test_fixed_dev_code(make_client, database_url, db, fake_sms):
    client = make_client(make_settings(database_url, dev_otp_code="1234"))
    client.post("/v1/auth/otp/send", json={"phone": "7111111101"})
    assert fake_sms.last_code == "1234"
    response = client.post("/v1/auth/otp/verify", json={"phone": "7111111101", "code": "1234", "app": "partner_app"})
    assert response.status_code == 200


def test_fixed_dev_code_refused_in_production(database_url):
    with pytest.raises(ValidationError, match="dev_otp_code cannot be used in production"):
        make_settings(database_url, dev_otp_code="1234", environment="production", sms_provider="console",
                      cookie_secure=True)


def test_fixed_dev_code_must_match_length(database_url):
    with pytest.raises(ValidationError, match="must have 4 digits"):
        make_settings(database_url, dev_otp_code="123456")
