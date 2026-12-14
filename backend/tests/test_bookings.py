"""Bookings (/v1/bookings) and partner jobs (/v1/partner/jobs)."""

from __future__ import annotations

import dataclasses
import datetime as dt

import pytest

from app.bookings import service as bookings_service
from app.catalogue import service as catalogue_service
from tests.conftest import WEB_REDIRECT, sign_in_with_google
from tests.test_catalogue import IST, add_partner, add_service, serve

TODAY = dt.date(2026, 12, 14)
TOMORROW = TODAY + dt.timedelta(days=1)
SLOTS = {}  # label -> id, filled by the `slots` fixture


class Clock:
    """The frozen 'now' used by the catalogue and bookings code (IST wall time)."""

    def __init__(self, monkeypatch):
        self.monkeypatch = monkeypatch
        self.set(10, 0)

    def set(self, hour, minute=0, day=TODAY):
        moment = dt.datetime.combine(day, dt.time(hour, minute), IST).astimezone(dt.UTC)
        self.monkeypatch.setattr(catalogue_service, "utcnow", lambda: moment)
        self.now = moment


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    return Clock(monkeypatch)


@pytest.fixture
def slots(client):
    SLOTS.clear()
    for slot in client.get("/v1/time-slots", params={"date": TOMORROW.isoformat()}).json()["slots"]:
        SLOTS[slot["label"]] = slot["id"]
    return SLOTS


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def otp_sign_in(client, fake_sms, phone):
    client.post("/v1/auth/otp/send", json={"phone": phone})
    response = client.post("/v1/auth/otp/verify",
                           json={"phone": phone, "code": fake_sms.last_code, "app": "partner_app"})
    assert response.status_code == 200, response.text
    return auth(response.json()["accessToken"])


def locality(client, name):
    return next(l["id"] for l in client.get("/v1/cities/kozhikode/localities").json() if l["name"] == name)


_GOOGLE: dict = {}


def new_customer(client, phone="9876500001", area="Nadakkavu"):
    """A new signed-in customer (own Google account) with a phone and one saved address;
    returns (headers, address id). phone=None leaves the phone out."""
    google = _GOOGLE["fake"]
    n = len(_GOOGLE.setdefault("seen", [])) + 1
    _GOOGLE["seen"].append(n)
    google.profile = dataclasses.replace(
        google.profile, sub=f"google-sub-{n}", email=f"customer{n}@gmail.com",
        name="Asha Menon" if n == 1 else f"Customer {n}",
    )
    response = sign_in_with_google(client, app="customer_web", redirect=WEB_REDIRECT)
    assert response.status_code == 200, response.text
    headers = auth(response.json()["accessToken"])
    if phone is not None:
        assert client.patch("/v1/me", json={"phone": phone}, headers=headers).status_code == 200
    address = client.post(
        "/v1/me/addresses",
        json={"locationType": "home", "line1": "12/A, Rose Villa", "landmark": "Govt. School",
              "localityId": locality(client, area), "pincode": "673011"},
        headers=headers,
    )
    assert address.status_code == 201, address.text
    return headers, address.json()["id"]


@pytest.fixture
def setup(client, db, fake_sms, fake_google, slots):
    """Shaji (individual plumber, serves Nadakkavu + West Hill), an agency with 2 staff, and a customer."""
    _GOOGLE.clear()
    _GOOGLE["fake"] = fake_google
    plumber = add_partner(db, 1, name="Shaji Plumbing", provider_type="individual", locality="West Hill")
    agency = add_partner(db, 2, name="Malabar Cleaners")
    db.execute("UPDATE partners SET staff_count = 2 WHERE id = %s", (agency,))
    serve(db, plumber, "Nadakkavu", "West Hill")
    serve(db, agency, "Nadakkavu")
    add_service(db, plumber, "pipe-fix", category="plumbing", price=249)
    add_service(db, agency, "deep-clean", price=2499)
    customer, address = new_customer(client)
    return {
        "plumber": otp_sign_in(client, fake_sms, "7111111101"),
        "agency": otp_sign_in(client, fake_sms, "7111111102"),
        "agency_id": agency,
        "customer": customer,
        "address": address,
    }


def book(client, setup, *, service="pipe-fix", day=TOMORROW, slot="02:00 PM - 04:00 PM", headers=None,
         address=None, **extra):
    body = {"serviceId": service, "date": day.isoformat(), "timeSlotId": SLOTS[slot],
            "addressId": address or setup["address"], **extra}
    return client.post("/v1/bookings", json=body, headers=headers or setup["customer"])


def slot_reason(client, service, day, label):
    slots = client.get(f"/v1/services/{service}/time-slots", params={"date": day.isoformat()}).json()["slots"]
    return next(s["reason"] for s in slots if s["label"] == label)


# --- booking -----------------------------------------------------------------


def test_book_a_service(client, setup):
    response = book(client, setup, notes="  Gate code 4412  ")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["code"].startswith("KC-") and int(body["code"][3:]) >= 1001
    assert body["status"] == "searching"
    assert body["service"] == {"id": "pipe-fix", "name": "Pipe Fix", "category": "Plumbing", "categoryCode": "plumbing"}
    assert body["provider"] == {"name": "Shaji Plumbing", "type": "Individual", "phone": None, "memberPhone": None}
    assert body["scheduledDate"] == TOMORROW.isoformat()
    assert body["timeSlot"]["label"] == "02:00 PM - 04:00 PM"
    assert body["address"] == {
        "id": setup["address"], "locationType": "home", "locality": "Nadakkavu",
        "text": "12/A, Rose Villa, Near Govt. School, Nadakkavu, Kozhikode 673011",
    }
    assert body["notes"] == "Gate code 4412"
    assert body["contactPhone"] == "9876500001"
    assert body["price"] == {"amount": 249.0, "visitingFee": 0.0, "platformFee": 0.0, "total": 249.0}
    assert body["paymentMethod"] == "pay_after" and body["paymentStatus"] == "pay_after_service"
    assert len(body["startOtp"]) == 4 and body["startOtp"].isdigit()
    assert body["canCancel"] is True and body["canReschedule"] is True and body["reschedulesLeft"] == 2
    assert body["reschedules"] == [] and body["pendingReschedule"] is None
    assert body["review"] is None and body["canReview"] is False
    # 15 minutes to respond (10:00 -> 10:15 IST)
    assert dt.datetime.fromisoformat(body["respondBy"]) == dt.datetime(2026, 12, 14, 10, 15, tzinfo=IST)
    # free cancellation until 2 hours before the 2 PM slot
    assert dt.datetime.fromisoformat(body["freeCancellationUntil"]) == dt.datetime(2026, 12, 15, 12, 0, tzinfo=IST)
    assert [(e["status"], e["actor"]) for e in body["events"]] == [("searching", "customer")]
    # the slot is held for the provider at once (an individual: 1 per slot)
    assert slot_reason(client, "pipe-fix", TOMORROW, "02:00 PM - 04:00 PM") == "full"


def test_codes_go_up(client, setup):
    first = book(client, setup).json()["code"]
    second = book(client, setup, slot="04:00 PM - 06:00 PM").json()["code"]
    assert int(second[3:]) == int(first[3:]) + 1


def test_pay_now_is_saved_unpaid(client, setup):
    body = book(client, setup, paymentMethod="pay_now").json()
    assert body["paymentMethod"] == "pay_now" and body["paymentStatus"] == "pending"


def test_respond_time_ends_when_the_slot_starts(client, setup, clock):
    clock.set(13, 50)
    body = book(client, setup, day=TODAY).json()
    assert dt.datetime.fromisoformat(body["respondBy"]) == dt.datetime(2026, 12, 14, 14, 0, tzinfo=IST)


def test_express_booking(client, setup):
    body = book(client, setup, day=TODAY, slot="Express (Within 60 mins)").json()
    assert body["status"] == "searching" and body["timeSlot"]["isExpress"] is True
    assert dt.datetime.fromisoformat(body["respondBy"]) == dt.datetime(2026, 12, 14, 10, 15, tzinfo=IST)


def test_fees_are_copied_onto_the_booking(client, db, setup):
    db.execute("UPDATE cities SET visiting_fee = 49, platform_fee = 9 WHERE slug = 'kozhikode'")
    code = book(client, setup).json()["code"]
    db.execute("UPDATE cities SET visiting_fee = 0, platform_fee = 0 WHERE slug = 'kozhikode'")
    price = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["price"]
    assert price == {"amount": 249.0, "visitingFee": 49.0, "platformFee": 9.0, "total": 307.0}


def test_two_customers_cannot_take_the_last_place(client, setup):
    assert book(client, setup).status_code == 201
    other, address = new_customer(client, phone="9876500002")
    response = book(client, setup, headers=other, address=address)
    assert response.status_code == 409
    assert response.json()["error"] == {
        "code": "slot_unavailable", "reason": "full",
        "message": "The provider is fully booked in this slot. Please pick another time.",
    }


def test_agency_takes_as_many_as_its_staff(client, setup):
    other, address = new_customer(client, phone="9876500002")
    third, address3 = new_customer(client, phone="9876500003")
    assert book(client, setup, service="deep-clean").status_code == 201
    assert book(client, setup, service="deep-clean", headers=other, address=address).status_code == 201
    response = book(client, setup, service="deep-clean", headers=third, address=address3)
    assert response.status_code == 409 and response.json()["error"]["reason"] == "full"


@pytest.mark.parametrize(
    "change, status, code",
    [
        ({"day": TODAY, "slot": "09:00 AM - 11:00 AM"}, 409, "slot_unavailable"),   # already started
        ({"day": TOMORROW, "slot": "Express (Within 60 mins)"}, 409, "slot_unavailable"),
        ({"service": "nope"}, 404, "service_not_found"),
        ({"address": "00000000-0000-0000-0000-000000000000"}, 404, "address_not_found"),
    ],
)
def test_booking_refused(client, setup, change, status, code):
    response = book(client, setup, **change)
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code


def test_area_not_served(client, setup):
    other, address = new_customer(client, phone="9876500002", area="Kovoor")
    response = book(client, setup, headers=other, address=address)
    assert response.status_code == 422 and response.json()["error"]["code"] == "area_not_served"


def test_another_customers_address_is_refused(client, setup):
    other, _ = new_customer(client, phone="9876500002")
    response = book(client, setup, headers=other)  # setup's address belongs to the first customer
    assert response.status_code == 404 and response.json()["error"]["code"] == "address_not_found"


def test_phone_is_needed(client, setup):
    headers, address = new_customer(client, phone=None)
    response = book(client, setup, headers=headers, address=address)
    assert response.status_code == 422 and response.json()["error"]["code"] == "phone_required"


def test_cannot_book_own_service(client, setup):
    # the plumber's owner adds an address and tries to book his own service
    address = client.post(
        "/v1/me/addresses",
        json={"locationType": "home", "line1": "House", "localityId": locality(client, "Nadakkavu")},
        headers=setup["plumber"],
    ).json()["id"]
    response = book(client, setup, headers=setup["plumber"], address=address)
    assert response.status_code == 422 and response.json()["error"]["code"] == "own_service"


def test_booking_needs_sign_in(client, setup):
    assert client.post("/v1/bookings", json={}).status_code == 401
    assert client.get("/v1/bookings").status_code == 401
    assert client.get("/v1/partner/jobs").status_code == 401


def test_body_validation(client, setup):
    response = book(client, setup, paymentMethod="card", notes="x" * 501)
    assert response.status_code == 422
    assert {d["field"] for d in response.json()["error"]["details"]} == {"paymentMethod", "notes"}


# --- partner: accept / decline / no answer --------------------------------------------------


def test_partner_accepts(client, setup):
    code = book(client, setup).json()["code"]
    new = client.get("/v1/partner/jobs", params={"tab": "new"}, headers=setup["plumber"]).json()
    assert new["total"] == 1
    job = new["items"][0]
    assert job["code"] == code and job["status"] == "searching"
    # before accepting: first name and area only
    assert job["customer"] == {"name": "Asha", "phone": None, "address": None,
                               "locationType": "home", "locality": "Nadakkavu"}
    assert job["partnerEarning"] == 211.65  # 249 - 15% commission
    assert job["respondBy"] is not None

    response = client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["plumber"])
    assert response.status_code == 200, response.text
    job = response.json()
    assert job["status"] == "accepted" and job["respondBy"] is None
    assert job["customer"]["name"] == "Asha Menon" and job["customer"]["phone"] == "9876500001"
    assert job["customer"]["address"].startswith("12/A, Rose Villa")
    assert [e["status"] for e in job["events"]] == ["searching", "accepted"]
    assert job["events"][1]["actor"] == "partner"

    booking = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert booking["status"] == "accepted" and booking["canCancel"] is True
    tabs = {tab: client.get("/v1/partner/jobs", params={"tab": tab}, headers=setup["plumber"]).json()["total"]
            for tab in ["new", "upcoming", "completed", "cancelled"]}
    assert tabs == {"new": 0, "upcoming": 1, "completed": 0, "cancelled": 0}
    # still holds the slot
    assert slot_reason(client, "pipe-fix", TOMORROW, "02:00 PM - 04:00 PM") == "full"


def test_partner_declines(client, setup):
    code = book(client, setup).json()["code"]
    response = client.post(f"/v1/partner/jobs/{code}/decline", json={"reason": "On leave"}, headers=setup["plumber"])
    assert response.status_code == 200 and response.json()["status"] == "cancelled"

    booking = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert booking["status"] == "cancelled" and booking["cancelCode"] == "declined"
    assert booking["cancelReason"] == "On leave" and booking["canCancel"] is False and booking["startOtp"] is None
    assert booking["events"][-1]["actor"] == "partner"
    # the slot is free again
    assert slot_reason(client, "pipe-fix", TOMORROW, "02:00 PM - 04:00 PM") is None
    again = client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["plumber"])
    assert again.status_code == 409 and again.json()["error"]["code"] == "job_cancelled"


def test_no_answer_in_15_minutes_declines(client, setup, clock):
    code = book(client, setup).json()["code"]
    clock.set(10, 14)
    assert client.get("/v1/partner/jobs", headers=setup["plumber"]).json()["total"] == 1
    clock.set(10, 15)
    assert client.get("/v1/partner/jobs", headers=setup["plumber"]).json()["total"] == 0
    booking = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert booking["status"] == "cancelled" and booking["cancelCode"] == "no_response"
    assert booking["events"][-1] == {**booking["events"][-1], "status": "cancelled", "actor": "system"}
    late = client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["plumber"])
    assert late.status_code == 409 and late.json()["error"]["code"] == "offer_expired"
    assert slot_reason(client, "pipe-fix", TOMORROW, "02:00 PM - 04:00 PM") is None


def test_expiry_job_runs_without_requests(client, db, setup, clock):
    """What the API's background loop does every minute."""
    import asyncio

    import psycopg
    from psycopg.rows import dict_row

    book(client, setup)
    book(client, setup, service="deep-clean")
    clock.set(10, 20)

    async def run():
        async with await psycopg.AsyncConnection.connect(db.info.dsn, autocommit=True, row_factory=dict_row) as conn:
            return await bookings_service.expire_offers(conn)

    assert asyncio.run(run()) == 2
    statuses = db.execute("SELECT status::text, cancel_code FROM bookings").fetchall()
    assert statuses == [{"status": "cancelled", "cancel_code": "no_response"}] * 2


def test_agency_assigns_a_team_member(client, db, setup):
    member = db.execute(
        """
        INSERT INTO team_members (partner_id, name, phone, skill_id)
        SELECT %s, 'Ravi', '9000000001', id FROM service_categories WHERE code = 'cleaning' RETURNING id
        """,
        (setup["agency_id"],),
    ).fetchone()["id"]
    code = book(client, setup, service="deep-clean").json()["code"]
    bad = client.post(f"/v1/partner/jobs/{code}/accept", json={"memberId": "00000000-0000-0000-0000-000000000000"},
                      headers=setup["agency"])
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "member_not_found"
    job = client.post(f"/v1/partner/jobs/{code}/accept", json={"memberId": str(member)}, headers=setup["agency"])
    assert job.json()["assignedMember"] == "Ravi"
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["assignedMember"] == "Ravi"


def test_partners_only_see_their_jobs(client, db, fake_sms, setup):
    code = book(client, setup).json()["code"]
    assert client.get(f"/v1/partner/jobs/{code}", headers=setup["agency"]).status_code == 404
    assert client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["agency"]).status_code == 404
    # a customer without a partner business
    response = client.get("/v1/partner/jobs", headers=setup["customer"])
    assert response.status_code == 403 and response.json()["error"]["code"] == "not_a_partner"
    # a partner still waiting for verification
    add_partner(db, 3, name="New Partner", status="pending")
    pending = otp_sign_in(client, fake_sms, "7111111103")
    response = client.get("/v1/partner/jobs", headers=pending)
    assert response.status_code == 403 and response.json()["error"]["code"] == "partner_not_verified"


def test_customers_only_see_their_bookings(client, setup):
    code = book(client, setup).json()["code"]
    other, _ = new_customer(client, phone="9876500002")
    assert client.get(f"/v1/bookings/{code}", headers=other).status_code == 404
    assert client.post(f"/v1/bookings/{code}/cancel", headers=other).status_code == 404
    assert client.get("/v1/bookings", headers=other).json()["total"] == 0


# --- start and complete -------------------------------------------------------------


def accepted_booking(client, setup, **kwargs):
    booking = book(client, setup, **kwargs).json()
    assert client.post(f"/v1/partner/jobs/{booking['code']}/accept", headers=setup["plumber"]).status_code == 200
    return booking


def test_start_and_complete(client, setup, clock):
    booking = accepted_booking(client, setup, day=TODAY)
    code, otp = booking["code"], booking["startOtp"]
    wrong = "0000" if otp != "0000" else "1111"

    response = client.post(f"/v1/partner/jobs/{code}/start", json={"code": wrong}, headers=setup["plumber"])
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "start_code_invalid" and response.json()["error"]["attemptsLeft"] == 4

    clock.set(14, 5)
    response = client.post(f"/v1/partner/jobs/{code}/start", json={"code": otp}, headers=setup["plumber"])
    assert response.status_code == 200 and response.json()["status"] == "in_progress"
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["canCancel"] is False

    response = client.post(f"/v1/partner/jobs/{code}/complete", headers=setup["plumber"])
    assert response.status_code == 200
    job = response.json()
    assert job["status"] == "completed" and job["paymentStatus"] == "collected"
    assert [e["status"] for e in job["events"]] == ["searching", "accepted", "in_progress", "completed"]

    booking = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert booking["status"] == "completed" and booking["startOtp"] is None
    assert client.get("/v1/bookings", params={"view": "past"}, headers=setup["customer"]).json()["total"] == 1
    assert client.get("/v1/partner/jobs", params={"tab": "completed"}, headers=setup["plumber"]).json()["total"] == 1


def test_pay_now_stays_unpaid_after_completing(client, setup):
    booking = accepted_booking(client, setup, day=TODAY, paymentMethod="pay_now")
    client.post(f"/v1/partner/jobs/{booking['code']}/start", json={"code": booking["startOtp"]}, headers=setup["plumber"])
    job = client.post(f"/v1/partner/jobs/{booking['code']}/complete", headers=setup["plumber"]).json()
    assert job["paymentStatus"] == "pending"


def test_start_code_locks_after_5_wrong_tries(client, setup):
    booking = accepted_booking(client, setup, day=TODAY)
    wrong = "0000" if booking["startOtp"] != "0000" else "1111"
    url = f"/v1/partner/jobs/{booking['code']}/start"
    for left in [4, 3, 2, 1, 0]:
        response = client.post(url, json={"code": wrong}, headers=setup["plumber"])
        assert response.json()["error"]["attemptsLeft"] == left
    response = client.post(url, json={"code": booking["startOtp"]}, headers=setup["plumber"])
    assert response.status_code == 423 and response.json()["error"]["code"] == "start_code_locked"


def test_cannot_start_before_the_booked_day(client, setup):
    booking = accepted_booking(client, setup)  # tomorrow
    response = client.post(f"/v1/partner/jobs/{booking['code']}/start", json={"code": booking["startOtp"]},
                           headers=setup["plumber"])
    assert response.status_code == 409 and response.json()["error"]["code"] == "too_early"


def test_steps_out_of_order(client, setup):
    code = book(client, setup).json()["code"]
    started = client.post(f"/v1/partner/jobs/{code}/start", json={"code": "1234"}, headers=setup["plumber"])
    assert started.status_code == 409 and started.json()["error"]["code"] == "invalid_status"
    assert client.post(f"/v1/partner/jobs/{code}/complete", headers=setup["plumber"]).status_code == 409
    bad = client.post(f"/v1/partner/jobs/{code}/start", json={"code": "12a4"}, headers=setup["plumber"])
    assert bad.status_code == 422


# --- customer cancels -------------------------------------------------------------


def test_cancel_while_waiting(client, setup):
    code = book(client, setup).json()["code"]
    response = client.post(f"/v1/bookings/{code}/cancel", json={"reason": "Fixed it myself"}, headers=setup["customer"])
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "cancelled" and body["cancelCode"] == "customer"
    assert body["cancelReason"] == "Fixed it myself" and body["lateCancellation"] is False
    # the partner's offer is withdrawn; the job shows under Cancelled
    jobs = {tab: client.get("/v1/partner/jobs", params={"tab": tab}, headers=setup["plumber"]).json()["total"]
            for tab in ["new", "cancelled"]}
    assert jobs == {"new": 0, "cancelled": 1}
    assert slot_reason(client, "pipe-fix", TOMORROW, "02:00 PM - 04:00 PM") is None
    again = client.post(f"/v1/bookings/{code}/cancel", headers=setup["customer"])
    assert again.status_code == 409 and again.json()["error"]["code"] == "cannot_cancel"


def test_cancel_inside_the_window_is_marked_late(client, setup, clock):
    code = accepted_booking(client, setup, day=TODAY)["code"]  # 2 PM today, free until 12:00
    clock.set(11, 59)
    other = accepted_booking(client, setup, day=TODAY, slot="04:00 PM - 06:00 PM")["code"]
    assert client.post(f"/v1/bookings/{code}/cancel", headers=setup["customer"]).json()["lateCancellation"] is False
    clock.set(14, 30)
    body = client.post(f"/v1/bookings/{other}/cancel", headers=setup["customer"]).json()
    assert body["status"] == "cancelled" and body["lateCancellation"] is True


def test_cannot_cancel_once_started(client, setup):
    booking = accepted_booking(client, setup, day=TODAY)
    client.post(f"/v1/partner/jobs/{booking['code']}/start", json={"code": booking["startOtp"]}, headers=setup["plumber"])
    response = client.post(f"/v1/bookings/{booking['code']}/cancel", headers=setup["customer"])
    assert response.status_code == 409 and response.json()["error"]["status"] == "in_progress"


# --- lists -----------------------------------------------------------------


def test_upcoming_and_past(client, setup):
    later = book(client, setup, slot="04:00 PM - 06:00 PM").json()["code"]
    sooner = book(client, setup, slot="11:00 AM - 01:00 PM").json()["code"]
    cancelled = book(client, setup, slot="06:00 PM - 08:00 PM").json()["code"]
    client.post(f"/v1/bookings/{cancelled}/cancel", headers=setup["customer"])

    upcoming = client.get("/v1/bookings", headers=setup["customer"]).json()
    assert [b["code"] for b in upcoming["items"]] == [sooner, later] and upcoming["total"] == 2
    past = client.get("/v1/bookings", params={"view": "past"}, headers=setup["customer"]).json()
    assert [b["code"] for b in past["items"]] == [cancelled]
    paged = client.get("/v1/bookings", params={"limit": 1, "offset": 1}, headers=setup["customer"]).json()
    assert [b["code"] for b in paged["items"]] == [later] and paged["total"] == 2
    assert client.get("/v1/bookings", params={"view": "all"}, headers=setup["customer"]).status_code == 422
