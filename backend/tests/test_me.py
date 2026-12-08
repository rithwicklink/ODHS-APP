"""/me (profile, phone, addresses) and /cities endpoints."""

from __future__ import annotations

import pytest

from tests.conftest import WEB_REDIRECT, sign_in_with_google

PHONE = "9876543210"


@pytest.fixture
def google_user(client):
    """Sign in a new Google user (no phone yet); returns auth headers."""
    response = sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT)
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['accessToken']}"}


def phone_user(client, fake_sms, phone=PHONE):
    client.post("/v1/auth/otp/send", json={"phone": phone})
    response = client.post(
        "/v1/auth/otp/verify", json={"phone": phone, "code": fake_sms.last_code, "app": "partner_app"}
    )
    assert response.status_code == 200, response.text
    return response.json()


def locality_id(client, name="Nadakkavu"):
    localities = client.get("/v1/cities/kozhikode/localities").json()
    return next(item["id"] for item in localities if item["name"] == name)


def add_address(client, headers, **overrides):
    body = {"locationType": "home", "line1": "12/A, Rose Villa", "localityId": locality_id(client), **overrides}
    return client.post("/v1/me/addresses", json=body, headers=headers)


def verify_phone(client, headers, fake_sms, phone=PHONE):
    assert client.post("/v1/me/phone/send", json={"phone": phone}, headers=headers).status_code == 202
    return client.post("/v1/me/phone/verify", json={"phone": phone, "code": fake_sms.last_code}, headers=headers)


# --- auth ---------------------------------------------------------------------


def test_requires_access_token(client):
    response = client.get("/v1/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
    assert client.get("/v1/me", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_token_stops_working_after_logout(client, google_user):
    assert client.get("/v1/me", headers=google_user).status_code == 200
    client.post("/v1/auth/logout")  # web: refresh cookie identifies the session
    assert client.get("/v1/me", headers=google_user).status_code == 401


def test_blocked_user_is_rejected(client, db, google_user):
    db.execute("UPDATE users SET is_blocked = true")
    assert client.get("/v1/me", headers=google_user).status_code == 401


# --- profile ------------------------------------------------------------------


def test_new_google_user_needs_onboarding(client, google_user):
    sign_in = sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT).json()
    assert sign_in["needsOnboarding"] is True and sign_in["needsPhone"] is True

    me = client.get("/v1/me", headers=google_user).json()
    assert me["fullName"] == "Asha Menon"
    assert me["gender"] is None and me["phone"] is None
    assert me["needsOnboarding"] is True


def test_update_name_and_gender(client, google_user):
    response = client.patch("/v1/me", json={"fullName": "  Asha K Menon ", "gender": "female"}, headers=google_user)
    assert response.status_code == 200
    assert response.json()["fullName"] == "Asha K Menon" and response.json()["gender"] == "female"

    # only the fields sent change; null clears gender
    response = client.patch("/v1/me", json={"gender": None}, headers=google_user)
    assert response.json()["fullName"] == "Asha K Menon" and response.json()["gender"] is None


@pytest.mark.parametrize("body", [{"fullName": None}, {"fullName": "A"}, {"gender": "unknown"}])
def test_update_profile_rejects_bad_values(client, google_user, body):
    response = client.patch("/v1/me", json=body, headers=google_user)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


# --- phone --------------------------------------------------------------------


def test_verify_phone(client, db, fake_sms, google_user):
    response = verify_phone(client, google_user, fake_sms)
    assert response.status_code == 200, response.text
    assert response.json()["phone"] == PHONE and response.json()["needsPhone"] is False
    assert db.execute("SELECT purpose FROM otp_codes").fetchone()["purpose"] == "verify_phone"


def test_login_code_cannot_verify_phone(client, fake_sms, google_user):
    client.post("/v1/auth/otp/send", json={"phone": PHONE})  # a sign-in code, not a verify code
    response = client.post(
        "/v1/me/phone/verify", json={"phone": PHONE, "code": fake_sms.last_code}, headers=google_user
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "otp_expired"


def test_wrong_phone_code_counts_attempts(client, fake_sms, google_user):
    client.post("/v1/me/phone/send", json={"phone": PHONE}, headers=google_user)
    wrong = "0000" if fake_sms.last_code != "0000" else "1111"
    response = client.post("/v1/me/phone/verify", json={"phone": PHONE, "code": wrong}, headers=google_user)
    assert response.status_code == 400
    assert response.json()["error"]["attemptsLeft"] == 4


def test_phone_of_another_account_is_refused(client, fake_sms, google_user):
    phone_user(client, fake_sms)  # someone already signed in with this number
    response = client.post("/v1/me/phone/send", json={"phone": PHONE}, headers=google_user)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "phone_in_use"


def test_save_phone_without_code(client, db, google_user):
    response = client.patch("/v1/me", json={"phone": "+91 98765 43210"}, headers=google_user)
    assert response.status_code == 200, response.text
    me = response.json()
    assert me["phone"] == PHONE and me["phoneVerified"] is False and me["needsPhone"] is True


def test_changing_phone_resets_verification(client, fake_sms, google_user):
    verify_phone(client, google_user, fake_sms)
    same = client.patch("/v1/me", json={"phone": PHONE}, headers=google_user).json()
    assert same["phoneVerified"] is True  # same number: still verified
    other = client.patch("/v1/me", json={"phone": "9123456780"}, headers=google_user).json()
    assert other["phone"] == "9123456780" and other["phoneVerified"] is False


def test_saving_phone_of_another_account_is_refused(client, fake_sms, google_user):
    phone_user(client, fake_sms)
    response = client.patch("/v1/me", json={"phone": PHONE}, headers=google_user)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "phone_in_use"
    assert client.patch("/v1/me", json={"phone": None}, headers=google_user).status_code == 422


def test_otp_sign_in_takes_unverified_number(client, db, fake_sms, google_user):
    client.patch("/v1/me", json={"phone": PHONE}, headers=google_user)  # typed in, never proved

    owner = phone_user(client, fake_sms)  # the real owner signs in with the SMS code
    assert owner["isNewUser"] is True and owner["user"]["phone"] == PHONE
    google_me = client.get("/v1/me", headers=google_user).json()
    assert google_me["phone"] is None and google_me["needsOnboarding"] is True


def test_verifying_takes_unverified_number(client, make_client, settings, fake_sms, google_user):
    client.patch("/v1/me", json={"phone": PHONE}, headers=google_user)
    other_client = make_client(settings)
    other = phone_user(other_client, fake_sms, "9123456780")
    other_headers = {"Authorization": f"Bearer {other['accessToken']}"}

    response = verify_phone(other_client, other_headers, fake_sms, phone=PHONE)
    assert response.status_code == 200, response.text
    assert response.json()["phone"] == PHONE and response.json()["phoneVerified"] is True
    assert client.get("/v1/me", headers=google_user).json()["phone"] is None


# --- addresses ----------------------------------------------------------------


def test_localities(client):
    response = client.get("/v1/cities/kozhikode/localities")
    assert response.status_code == 200
    names = [item["name"] for item in response.json()]
    assert "Nadakkavu" in names and names == sorted(names)
    assert client.get("/v1/cities/atlantis/localities").status_code == 404


def test_first_address_becomes_default(client, google_user):
    response = add_address(client, google_user, landmark="  ", pincode="673011", isDefault=False)
    assert response.status_code == 201, response.text
    address = response.json()
    assert address["isDefault"] is True
    assert address["localityName"] == "Nadakkavu" and address["cityName"] == "Kozhikode"
    assert address["landmark"] is None and address["pincode"] == "673011"


def test_only_one_default(client, google_user):
    first = add_address(client, google_user).json()
    second = add_address(client, google_user, locationType="office", line1="Hilite Business Park", isDefault=True).json()

    addresses = client.get("/v1/me/addresses", headers=google_user).json()
    assert [a["id"] for a in addresses] == [second["id"], first["id"]]
    assert [a["isDefault"] for a in addresses] == [True, False]

    response = client.patch(f"/v1/me/addresses/{first['id']}", json={"isDefault": True}, headers=google_user)
    assert response.json()["isDefault"] is True
    defaults = [a["id"] for a in client.get("/v1/me/addresses", headers=google_user).json() if a["isDefault"]]
    assert defaults == [first["id"]]


def test_edit_address(client, google_user):
    address = add_address(client, google_user).json()
    response = client.patch(
        f"/v1/me/addresses/{address['id']}",
        json={"line1": "Flat 4B", "localityId": locality_id(client, "West Hill"), "landmark": None},
        headers=google_user,
    )
    assert response.status_code == 200
    assert response.json()["line1"] == "Flat 4B" and response.json()["localityName"] == "West Hill"


def test_deleting_default_promotes_another(client, google_user):
    first = add_address(client, google_user).json()
    second = add_address(client, google_user, line1="Second", isDefault=True).json()

    assert client.delete(f"/v1/me/addresses/{second['id']}", headers=google_user).status_code == 204
    remaining = client.get("/v1/me/addresses", headers=google_user).json()
    assert [(a["id"], a["isDefault"]) for a in remaining] == [(first["id"], True)]


def test_last_address_cannot_be_deleted(client, google_user):
    only = add_address(client, google_user).json()
    response = client.delete(f"/v1/me/addresses/{only['id']}", headers=google_user)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "last_address"


def test_other_users_address_is_not_found(client, fake_sms, google_user):
    address = add_address(client, google_user).json()
    other = {"Authorization": f"Bearer {phone_user(client, fake_sms, '9123456780')['accessToken']}"}

    assert client.patch(f"/v1/me/addresses/{address['id']}", json={"line1": "x"}, headers=other).status_code == 404
    assert client.delete(f"/v1/me/addresses/{address['id']}", headers=other).status_code == 404
    assert client.get("/v1/me/addresses", headers=other).json() == []


@pytest.mark.parametrize(
    "overrides, field",
    [({"line1": "  "}, "line1"), ({"pincode": "12345"}, "pincode"), ({"locationType": "boat"}, "locationType")],
)
def test_address_validation(client, google_user, overrides, field):
    response = add_address(client, google_user, **overrides)
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == field


def test_unknown_locality(client, google_user):
    response = add_address(client, google_user, localityId=32000)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "locality_not_found"


# --- onboarding ---------------------------------------------------------------


def test_onboarding_complete_after_name_phone_and_address(client, fake_sms, google_user):
    client.patch("/v1/me", json={"gender": "female"}, headers=google_user)
    assert client.get("/v1/me", headers=google_user).json()["needsOnboarding"] is True
    verify_phone(client, google_user, fake_sms)
    assert client.get("/v1/me", headers=google_user).json()["needsOnboarding"] is True
    add_address(client, google_user)
    assert client.get("/v1/me", headers=google_user).json()["needsOnboarding"] is False

    # and the next sign-in says so too
    again = sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT).json()
    assert again["needsOnboarding"] is False and again["user"]["gender"] == "female"


def test_unverified_phone_completes_onboarding(client, google_user):
    client.patch("/v1/me", json={"gender": "male", "phone": PHONE}, headers=google_user)
    add_address(client, google_user)
    me = client.get("/v1/me", headers=google_user).json()
    assert me["needsOnboarding"] is False and me["needsPhone"] is True
