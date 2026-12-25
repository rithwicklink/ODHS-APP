"""After booking: reschedule, provider's phone, reviews and other providers."""

from __future__ import annotations

import datetime as dt

import pytest

from tests.test_bookings import (  # noqa: F401  (fixtures)
    SLOTS,
    TODAY,
    TOMORROW,
    accepted_booking,
    book,
    clock,
    setup,
    slot_reason,
    slots,
)
from tests.test_catalogue import IST, add_partner, add_service, serve

DAY_AFTER = TOMORROW + dt.timedelta(days=1)
TWO_PM, FOUR_PM, SIX_PM = "02:00 PM - 04:00 PM", "04:00 PM - 06:00 PM", "06:00 PM - 08:00 PM"


def move(client, setup, code, *, day=DAY_AFTER, slot=FOUR_PM):
    return client.post(f"/v1/bookings/{code}/reschedule",
                       json={"date": day.isoformat(), "timeSlotId": SLOTS[slot]}, headers=setup["customer"])


def job(client, setup, code):
    return client.get(f"/v1/partner/jobs/{code}", headers=setup["plumber"]).json()


# --- reschedule while waiting for the provider ------------------------------------------


def test_reschedule_while_waiting_applies_at_once(client, setup, clock):
    code = book(client, setup).json()["code"]
    clock.set(10, 10)
    response = move(client, setup, code)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "searching"
    assert body["scheduledDate"] == DAY_AFTER.isoformat() and body["timeSlot"]["label"] == FOUR_PM
    assert body["pendingReschedule"] is None and body["reschedulesLeft"] == 1
    (change,) = body["reschedules"]
    assert change["status"] == "applied" and change["fromSlot"] == TWO_PM and change["toSlot"] == FOUR_PM
    # the provider gets a fresh 15 minutes from now
    assert dt.datetime.fromisoformat(body["respondBy"]) == dt.datetime(2026, 12, 14, 10, 25, tzinfo=IST)
    # old slot free, new slot held
    assert slot_reason(client, "pipe-fix", TOMORROW, TWO_PM) is None
    assert slot_reason(client, "pipe-fix", DAY_AFTER, FOUR_PM) == "full"
    clock.set(10, 20)
    assert client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["plumber"]).status_code == 200


# --- reschedule once accepted: a request to the provider ----------------------------------


def test_reschedule_request_accepted_by_the_provider(client, setup):
    booking = accepted_booking(client, setup)
    code = booking["code"]
    body = move(client, setup, code).json()
    # still the old time until the provider answers; the new slot is held
    assert body["status"] == "accepted" and body["scheduledDate"] == TOMORROW.isoformat()
    pending = body["pendingReschedule"]
    assert pending["status"] == "pending" and pending["toDate"] == DAY_AFTER.isoformat()
    assert pending["respondBy"] is not None and body["canReschedule"] is False
    assert slot_reason(client, "pipe-fix", DAY_AFTER, FOUR_PM) == "full"
    assert slot_reason(client, "pipe-fix", TOMORROW, TWO_PM) == "full"

    # the partner sees it on the job, in the Upcoming tab
    upcoming = client.get("/v1/partner/jobs", params={"tab": "upcoming"}, headers=setup["plumber"]).json()
    assert upcoming["items"][0]["pendingReschedule"]["toSlot"] == FOUR_PM

    response = client.post(f"/v1/partner/jobs/{code}/reschedule/accept", headers=setup["plumber"])
    assert response.status_code == 200, response.text
    moved = response.json()
    assert moved["scheduledDate"] == DAY_AFTER.isoformat() and moved["timeSlot"]["label"] == FOUR_PM
    assert moved["pendingReschedule"] is None and moved["reschedules"][-1]["status"] == "accepted"
    # same start code; the old slot is free again
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["startOtp"] == booking["startOtp"]
    assert slot_reason(client, "pipe-fix", TOMORROW, TWO_PM) is None
    again = client.post(f"/v1/partner/jobs/{code}/reschedule/accept", headers=setup["plumber"])
    assert again.status_code == 409 and again.json()["error"]["code"] == "no_reschedule_request"


def test_reschedule_request_declined_keeps_the_old_time(client, setup):
    code = accepted_booking(client, setup)["code"]
    move(client, setup, code)
    response = client.post(f"/v1/partner/jobs/{code}/reschedule/decline", json={"reason": "Busy that day"},
                           headers=setup["plumber"])
    assert response.status_code == 200
    body = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert body["status"] == "accepted" and body["scheduledDate"] == TOMORROW.isoformat()
    last = body["reschedules"][-1]
    assert last["status"] == "declined" and last["reason"] == "Busy that day"
    assert body["canReschedule"] is True and body["reschedulesLeft"] == 1
    assert slot_reason(client, "pipe-fix", DAY_AFTER, FOUR_PM) is None


def test_unanswered_request_expires_and_keeps_the_old_time(client, setup, clock):
    code = accepted_booking(client, setup)["code"]
    move(client, setup, code)
    clock.set(10, 15)
    body = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert body["status"] == "accepted" and body["scheduledDate"] == TOMORROW.isoformat()
    assert body["reschedules"][-1]["status"] == "expired" and body["pendingReschedule"] is None
    late = client.post(f"/v1/partner/jobs/{code}/reschedule/accept", headers=setup["plumber"])
    assert late.status_code == 409 and late.json()["error"]["code"] == "reschedule_expired"
    assert slot_reason(client, "pipe-fix", DAY_AFTER, FOUR_PM) is None


def test_request_must_be_answered_before_the_new_slot_starts(client, setup, clock):
    code = accepted_booking(client, setup, day=TODAY, slot=SIX_PM)["code"]
    clock.set(13, 55)
    body = move(client, setup, code, day=TODAY, slot=TWO_PM).json()
    assert dt.datetime.fromisoformat(body["pendingReschedule"]["respondBy"]) == dt.datetime(
        2026, 12, 14, 14, 0, tzinfo=IST)


def test_reschedule_rules(client, setup, clock):
    code = accepted_booking(client, setup)["code"]
    same = move(client, setup, code, day=TOMORROW, slot=TWO_PM)
    assert same.status_code == 422 and same.json()["error"]["code"] == "same_time"
    assert move(client, setup, code, day=TODAY, slot="Express (Within 60 mins)").json()["error"]["code"] == "express_not_allowed"
    past = move(client, setup, code, day=TODAY, slot="09:00 AM - 11:00 AM")
    assert past.status_code == 409 and past.json()["error"]["reason"] == "past"

    move(client, setup, code)
    pending = move(client, setup, code, slot=SIX_PM)
    assert pending.status_code == 409 and pending.json()["error"]["code"] == "reschedule_pending"
    client.post(f"/v1/partner/jobs/{code}/reschedule/decline", headers=setup["plumber"])
    r = move(client, setup, code, slot=SIX_PM)
    assert r.status_code == 200, r.text
    r = client.post(f"/v1/partner/jobs/{code}/reschedule/accept", headers=setup["plumber"])
    assert r.status_code == 200, r.text
    limit = move(client, setup, code, day=TOMORROW, slot=FOUR_PM)
    assert limit.status_code == 409 and limit.json()["error"]["code"] == "reschedule_limit"


def test_no_reschedule_after_the_free_cancellation_time(client, setup, clock):
    code = accepted_booking(client, setup, day=TODAY)["code"]  # 2 PM, free until 12:00
    clock.set(12, 1)
    body = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert body["canReschedule"] is False
    response = move(client, setup, code)
    assert response.status_code == 409 and response.json()["error"]["code"] == "reschedule_closed"


def test_cancel_or_start_withdraws_the_request(client, setup):
    code = accepted_booking(client, setup)["code"]
    move(client, setup, code)
    client.post(f"/v1/bookings/{code}/cancel", headers=setup["customer"])
    body = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert body["reschedules"][-1]["status"] == "withdrawn"
    assert slot_reason(client, "pipe-fix", DAY_AFTER, FOUR_PM) is None
    cancelled = move(client, setup, code)
    assert cancelled.status_code == 409 and cancelled.json()["error"]["code"] == "cannot_reschedule"


def test_only_the_owner_can_reschedule(client, setup):
    code = accepted_booking(client, setup)["code"]
    other = client.post(f"/v1/bookings/{code}/reschedule",
                        json={"date": DAY_AFTER.isoformat(), "timeSlotId": SLOTS[FOUR_PM]}, headers=setup["plumber"])
    assert other.status_code == 404
    agency = client.post(f"/v1/partner/jobs/{code}/reschedule/accept", headers=setup["agency"])
    assert agency.status_code == 404


# --- provider's phone ---------------------------------------------------------------


def test_provider_phone_only_while_the_job_is_on(client, db, setup):
    code = book(client, setup).json()["code"]
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["provider"]["phone"] is None
    client.post(f"/v1/partner/jobs/{code}/accept", headers=setup["plumber"])
    provider = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["provider"]
    assert provider["phone"] == "7111111101" and provider["memberPhone"] is None
    client.post(f"/v1/bookings/{code}/cancel", headers=setup["customer"])
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["provider"]["phone"] is None


def test_agency_member_phone(client, db, setup):
    member = db.execute(
        """
        INSERT INTO team_members (partner_id, name, phone, skill_id)
        SELECT %s, 'Suresh P.', '7200000001', id FROM service_categories WHERE code = 'cleaning' RETURNING id
        """,
        (setup["agency_id"],),
    ).fetchone()["id"]
    code = book(client, setup, service="deep-clean").json()["code"]
    client.post(f"/v1/partner/jobs/{code}/accept", json={"memberId": str(member)}, headers=setup["agency"])
    provider = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["provider"]
    assert provider["phone"] == "7111111102" and provider["memberPhone"] == "7200000001"


# --- reviews -----------------------------------------------------------------------


def completed(client, setup):
    booking = accepted_booking(client, setup, day=TODAY)
    client.post(f"/v1/partner/jobs/{booking['code']}/start", json={"code": booking["startOtp"]},
                headers=setup["plumber"])
    client.post(f"/v1/partner/jobs/{booking['code']}/complete", headers=setup["plumber"])
    return booking["code"]


def review(client, setup, code, rating, comment=""):
    return client.post(f"/v1/bookings/{code}/review", json={"rating": rating, "comment": comment},
                       headers=setup["customer"])


def test_rate_and_edit_a_completed_booking(client, setup):
    code = completed(client, setup)
    assert client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()["canReview"] is True
    response = review(client, setup, code, 4, "  Quick and tidy  ")
    assert response.status_code == 200, response.text
    mine = response.json()["review"]
    assert mine["rating"] == 4 and mine["comment"] == "Quick and tidy"
    assert dt.datetime.fromisoformat(mine["editableUntil"]) > dt.datetime(2027, 1, 13, tzinfo=IST)

    reviews = client.get("/v1/services/pipe-fix/reviews").json()
    assert reviews["summary"]["count"] == 1 and reviews["items"][0]["author"] == "Asha M."
    assert client.get("/v1/services/pipe-fix").json()["rating"] == 4.0

    review(client, setup, code, 5, "")
    reviews = client.get("/v1/services/pipe-fix/reviews").json()
    assert reviews["summary"]["count"] == 1 and reviews["items"][0]["rating"] == 5
    assert reviews["items"][0]["comment"] is None


def test_review_locks_after_30_days(client, setup, clock):
    code = completed(client, setup)
    clock.set(14, 0, day=TODAY + dt.timedelta(days=31))
    body = client.get(f"/v1/bookings/{code}", headers=setup["customer"]).json()
    assert body["canReview"] is False
    response = review(client, setup, code, 3)
    assert response.status_code == 409 and response.json()["error"]["code"] == "review_locked"


def test_cannot_review_before_completion(client, setup):
    code = accepted_booking(client, setup)["code"]
    response = review(client, setup, code, 5)
    assert response.status_code == 409 and response.json()["error"]["code"] == "cannot_review"


@pytest.mark.parametrize("body", [{"rating": 0}, {"rating": 6}, {"rating": 5, "comment": "x" * 1001}, {}])
def test_review_validation(client, setup, body):
    code = completed(client, setup)
    response = client.post(f"/v1/bookings/{code}/review", json=body, headers=setup["customer"])
    assert response.status_code == 422


# --- other providers ---------------------------------------------------------------


@pytest.fixture
def plumbers(db, setup):
    """Three more plumbers: two serve Nadakkavu (one busy at 2 PM tomorrow), one doesn't."""
    best = add_partner(db, 3, name="Best Plumbers", provider_type="individual")
    busy = add_partner(db, 4, name="Busy Plumbers", provider_type="individual")
    far = add_partner(db, 5, name="Far Plumbers", provider_type="individual", locality="West Hill")
    serve(db, best, "Nadakkavu")
    serve(db, busy, "Nadakkavu")
    serve(db, far, "West Hill")
    add_service(db, best, "tap-fix", category="plumbing", price=199, rating=4.9)
    add_service(db, busy, "leak-fix", category="plumbing", price=299, rating=4.8)
    add_service(db, far, "drain-fix", category="plumbing", price=149)
    add_service(db, best, "best-clean", category="cleaning")
    return {"busy": busy}


def test_other_providers_after_a_decline(client, setup, plumbers):
    code = book(client, setup).json()["code"]
    # Busy Plumbers takes the 2 PM slot tomorrow with another customer's booking
    busy = book(client, setup, service="leak-fix").json()
    assert busy["status"] == "searching"
    client.post(f"/v1/partner/jobs/{code}/decline", headers=setup["plumber"])

    response = client.get(f"/v1/bookings/{code}/alternatives", headers=setup["customer"])
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["date"] == TOMORROW.isoformat() and body["timeSlot"]["label"] == TWO_PM and body["slotOpen"] is True
    assert [s["id"] for s in body["items"]] == ["tap-fix"]


def test_other_providers_after_no_answer_when_the_slot_has_passed(client, setup, plumbers, clock):
    code = book(client, setup, day=TODAY).json()["code"]
    clock.set(15, 0)
    body = client.get(f"/v1/bookings/{code}/alternatives", headers=setup["customer"]).json()
    assert body["slotOpen"] is False and body["items"] == []


def test_no_alternatives_for_live_or_customer_cancelled_bookings(client, setup):
    code = book(client, setup).json()["code"]
    live = client.get(f"/v1/bookings/{code}/alternatives", headers=setup["customer"])
    assert live.status_code == 409 and live.json()["error"]["code"] == "no_alternatives"
    client.post(f"/v1/bookings/{code}/cancel", headers=setup["customer"])
    assert client.get(f"/v1/bookings/{code}/alternatives", headers=setup["customer"]).status_code == 409
