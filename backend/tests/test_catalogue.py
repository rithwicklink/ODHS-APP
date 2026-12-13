"""Public catalogue: /categories, /cities/{city}/services, /services/{slug} (+ /reviews, /time-slots), /time-slots."""

from __future__ import annotations

import datetime as dt

import pytest

from app.catalogue import service as catalogue_service
from tests.conftest import DB_DIR

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))


def add_partner(db, n, *, name, status="verified", provider_type="agency", locality="Nadakkavu"):
    user = db.execute(
        "INSERT INTO users (phone, phone_verified_at, full_name) VALUES (%s, now(), 'Owner') RETURNING id",
        (f"71111111{n:02d}",),
    ).fetchone()
    return db.execute(
        """
        INSERT INTO partners (owner_user_id, provider_type, business_name, owner_name, phone, city_id,
                              base_locality_id, verification_status, verified_at, rating_avg, rating_count)
        SELECT %s, %s, %s, 'Owner', %s, c.id, l.id, %s, CASE WHEN %s = 'verified' THEN now() END, 4.5, 10
          FROM cities c JOIN localities l ON l.city_id = c.id AND l.name = %s
         WHERE c.slug = 'kozhikode'
        RETURNING id
        """,
        (user["id"], provider_type, name, f"71111111{n:02d}", status, status, locality),
    ).fetchone()["id"]


def add_service(db, partner_id, slug, *, category="cleaning", price=500, rating=4.5, reviews=10,
                available_today=True, active=True, deleted=False, tag=None, minutes=60):
    db.execute(
        """
        INSERT INTO services (partner_id, category_id, slug, name, price, duration_minutes, tag, description,
                              inclusions, is_active, available_today, rating_avg, review_count, deleted_at)
        SELECT %s, id, %s, %s, %s, %s, %s, 'About ' || %s, ARRAY['Step one', 'Step two'], %s, %s, %s, %s,
               CASE WHEN %s THEN now() END
          FROM service_categories WHERE code = %s
        """,
        (partner_id, slug, slug.replace("-", " ").title(), price, minutes, tag, slug, active, available_today,
         rating, reviews, deleted, category),
    )


def serve(db, partner_id, *localities):
    db.execute(
        """
        INSERT INTO partner_service_areas (partner_id, locality_id)
        SELECT %s, l.id FROM localities l JOIN cities c ON c.id = l.city_id
         WHERE c.slug = 'kozhikode' AND l.name = ANY (%s)
        """,
        (partner_id, list(localities)),
    )


def customer(db, n, name="Asha Menon"):
    return db.execute(
        "INSERT INTO users (phone, phone_verified_at, full_name) VALUES (%s, now(), %s) RETURNING id",
        (f"72222222{n:02d}", name),
    ).fetchone()["id"]


def add_booking(db, slug, day, slot_label, *, customer_id, status="searching"):
    """A booking of `slug` on `day` in the slot with `slot_label`; returns its id."""
    done = status == "completed"
    return db.execute(
        """
        INSERT INTO bookings (code, customer_id, service_id, partner_id, service_name, category_id, amount,
                              scheduled_date, time_slot_id, address_text, city_id, contact_phone,
                              payment_method, payment_status, status, start_otp,
                              accepted_at, started_at, completed_at, cancelled_at, cancelled_by, cancel_code)
        SELECT 'KC-' || (10000 + (SELECT count(*) FROM bookings)), u.id, s.id,
               CASE WHEN %(status)s IN ('accepted', 'completed') THEN s.partner_id END,
               s.name, s.category_id, s.price, %(day)s, t.id, 'Test address', p.city_id, u.phone,
               'pay_after', CASE WHEN %(done)s THEN 'collected' ELSE 'pay_after_service' END::payment_status,
               %(status)s::booking_status, '1234',
               CASE WHEN %(status)s IN ('accepted', 'completed') THEN now() END,
               CASE WHEN %(done)s THEN now() END, CASE WHEN %(done)s THEN now() END,
               CASE WHEN %(status)s = 'cancelled' THEN now() END,
               CASE WHEN %(status)s = 'cancelled' THEN 'customer' END::actor_type,
               CASE WHEN %(status)s = 'cancelled' THEN 'customer' END
          FROM services s JOIN partners p ON p.id = s.partner_id, users u, time_slots t
         WHERE s.slug = %(slug)s AND u.id = %(customer)s AND t.label = %(slot)s
        RETURNING id
        """,
        {"slug": slug, "day": day, "slot": slot_label, "customer": customer_id, "status": status, "done": done},
    ).fetchone()["id"]


@pytest.fixture(autouse=True)
def morning(monkeypatch):
    """Every test starts at 10:00 IST on 14 Dec 2026 (tests can move the clock with `at`)."""
    moment = dt.datetime(2026, 12, 14, 10, 0, tzinfo=IST)
    monkeypatch.setattr(catalogue_service, "utcnow", lambda: moment.astimezone(dt.UTC))


TODAY = dt.date(2026, 12, 14)


@pytest.fixture
def catalogue(db):
    cleaners = add_partner(db, 1, name="Malabar Cleaners")
    plumber = add_partner(db, 2, name="Shaji Plumbing", provider_type="individual", locality="West Hill")
    pending = add_partner(db, 3, name="Not Yet Verified", status="pending")
    serve(db, cleaners, "Nadakkavu", "Kovoor")
    serve(db, plumber, "West Hill", "Nadakkavu")

    add_service(db, cleaners, "deep-clean", price=2499, rating=4.9, reviews=500, minutes=240, tag="Top Agency")
    add_service(db, cleaners, "sofa-clean", price=699, rating=4.7, reviews=900, available_today=False)
    add_service(db, plumber, "pipe-fix", category="plumbing", price=249, rating=4.8, reviews=200, minutes=45)
    # never listed:
    add_service(db, cleaners, "old-service", active=False)
    add_service(db, cleaners, "deleted-service", deleted=True)
    add_service(db, pending, "pending-partner-service")
    return {"cleaners": cleaners, "plumber": plumber}


def slugs(response):
    return [item["id"] for item in response.json()["items"]]


# --- categories -----------------------------------------------------------------


def test_categories_with_counts(client, catalogue):
    response = client.get("/v1/categories")
    assert response.status_code == 200
    by_code = {c["code"]: c for c in response.json()}
    assert [c["code"] for c in response.json()] == ["cleaning", "plumbing", "electrical", "ac_repair"]
    assert by_code["cleaning"]["serviceCount"] == 2
    assert by_code["plumbing"]["serviceCount"] == 1
    assert by_code["electrical"] == {"code": "electrical", "name": "Electrical", "requiresLicense": True, "serviceCount": 0}


def test_unknown_city(client):
    assert client.get("/v1/categories", params={"city": "atlantis"}).status_code == 404
    response = client.get("/v1/cities/atlantis/services")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "city_not_found"


# --- service list -----------------------------------------------------------------


def test_lists_only_bookable_services(client, catalogue):
    response = client.get("/v1/cities/kozhikode/services")
    assert response.status_code == 200
    body = response.json()
    assert slugs(response) == ["deep-clean", "pipe-fix", "sofa-clean"]  # default sort: rating
    assert body["total"] == 3 and body["limit"] == 20 and body["offset"] == 0

    item = body["items"][0]
    assert item == {
        "id": "deep-clean",
        "name": "Deep Clean",
        "category": "Cleaning",
        "categoryCode": "cleaning",
        "providerName": "Malabar Cleaners",
        "providerType": "Agency",
        "location": "Nadakkavu",
        "price": 2499.0,
        "duration": "4 hrs",
        "durationMinutes": 240,
        "rating": 4.9,
        "reviews": 500,
        "availableToday": True,
        "tag": "Top Agency",
        "description": "About deep-clean",
        "inclusions": ["Step one", "Step two"],
        "coverPhoto": None,
        "policy": {"visitingFee": 0.0, "platformFee": 0.0, "freeCancellationHours": 2},
    }


@pytest.mark.parametrize(
    "sort, expected",
    [
        ("popular", ["sofa-clean", "deep-clean", "pipe-fix"]),
        ("price_asc", ["pipe-fix", "sofa-clean", "deep-clean"]),
        ("price_desc", ["deep-clean", "sofa-clean", "pipe-fix"]),
    ],
)
def test_sorting(client, catalogue, sort, expected):
    assert slugs(client.get("/v1/cities/kozhikode/services", params={"sort": sort})) == expected


def test_filters(client, catalogue):
    url = "/v1/cities/kozhikode/services"
    assert slugs(client.get(url, params={"category": "plumbing"})) == ["pipe-fix"]
    assert slugs(client.get(url, params={"availableToday": "false"})) == ["sofa-clean"]
    assert slugs(client.get(url, params={"q": "shaji"})) == ["pipe-fix"]          # provider name
    assert slugs(client.get(url, params={"q": "west hill"})) == ["pipe-fix"]      # locality
    assert slugs(client.get(url, params={"q": "top agency"})) == ["deep-clean"]   # tag
    assert slugs(client.get(url, params={"q": "100%"})) == []                     # % is not a wildcard
    assert slugs(client.get(url, params={"category": "electrical"})) == []
    assert slugs(client.get(url, params={"providerType": "individual"})) == ["pipe-fix"]
    assert client.get(url, params={"providerType": "company"}).status_code == 422
    localities = {l["name"]: l["id"] for l in client.get("/v1/cities/kozhikode/localities").json()}
    # locality = areas the provider serves, not where it is based
    assert slugs(client.get(url, params={"locality": localities["West Hill"]})) == ["pipe-fix"]
    assert slugs(client.get(url, params={"locality": localities["Kovoor"]})) == ["deep-clean", "sofa-clean"]
    assert slugs(client.get(url, params={"locality": localities["Nadakkavu"]})) == ["deep-clean", "pipe-fix", "sofa-clean"]
    assert slugs(client.get(url, params={"locality": localities["Palayam"]})) == []


def test_paging(client, catalogue):
    response = client.get("/v1/cities/kozhikode/services", params={"limit": 2, "offset": 2})
    assert slugs(response) == ["sofa-clean"] and response.json()["total"] == 3
    assert client.get("/v1/cities/kozhikode/services", params={"limit": 51}).status_code == 422
    assert client.get("/v1/cities/kozhikode/services", params={"sort": "cheapest"}).status_code == 422


# --- service detail -----------------------------------------------------------------


def test_service_detail(client, catalogue):
    response = client.get("/v1/services/pipe-fix")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Pipe Fix" and body["duration"] == "45 mins" and body["city"] == "Kozhikode"
    provider = body["provider"]
    assert provider["name"] == "Shaji Plumbing" and provider["type"] == "Individual"
    assert provider["locality"] == "West Hill" and provider["rating"] == 4.5 and provider["ratingCount"] == 10
    assert provider["serviceAreaCount"] == 2
    assert [a["name"] for a in provider["serviceAreas"]] == ["Nadakkavu", "West Hill"]
    assert body["photos"] == [] and body["moreFromProvider"] == []
    assert body["policy"] == {"visitingFee": 0.0, "platformFee": 0.0, "freeCancellationHours": 2}


def test_detail_photos_more_and_city_policy(client, db, catalogue):
    db.execute(
        """
        INSERT INTO service_photos (service_id, url, caption, sort_order)
        SELECT id, u.url, u.caption, u.n FROM services,
               (VALUES ('/demo/b.jpg', NULL, 2), ('https://cdn.example/a.jpg', 'Before', 1)) AS u(url, caption, n)
         WHERE slug = 'deep-clean'
        """
    )
    db.execute("UPDATE cities SET visiting_fee = 49, free_cancellation_hours = 4 WHERE slug = 'kozhikode'")
    body = client.get("/v1/services/deep-clean").json()
    assert body["photos"] == [
        {"url": "https://cdn.example/a.jpg", "caption": "Before"},
        {"url": "/demo/b.jpg", "caption": None},
    ]
    assert body["coverPhoto"] == "https://cdn.example/a.jpg"
    # other listed services of the same provider (not inactive / deleted ones)
    assert [s["id"] for s in body["moreFromProvider"]] == ["sofa-clean"]
    assert body["policy"] == {"visitingFee": 49.0, "platformFee": 0.0, "freeCancellationHours": 4}
    items = client.get("/v1/cities/kozhikode/services").json()["items"]
    assert items[0]["coverPhoto"] == "https://cdn.example/a.jpg" and items[0]["policy"]["visitingFee"] == 49.0


@pytest.mark.parametrize("slug", ["old-service", "deleted-service", "pending-partner-service", "nope"])
def test_unlisted_service_is_not_found(client, catalogue, slug):
    response = client.get(f"/v1/services/{slug}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "service_not_found"


# --- reviews -----------------------------------------------------------------


def test_reviews(client, db, catalogue):
    names = ["Asha Menon", "Rahul", "Fathima Koya Beevi", None]
    for n, (name, rating) in enumerate(zip(names, [5, 4, 5, 2]), start=1):
        user = customer(db, n, name) if name else db.execute(
            "INSERT INTO users (phone, phone_verified_at) VALUES ('7222222299', now()) RETURNING id"
        ).fetchone()["id"]
        booking = add_booking(db, "pipe-fix", TODAY - dt.timedelta(days=n), "09:00 AM - 11:00 AM",
                              customer_id=user, status="completed")
        db.execute(
            "INSERT INTO reviews (booking_id, rating, comment, created_at) VALUES (%s, %s, %s, now() - %s * interval '1 day')",
            (booking, rating, f"Comment {n}", n),
        )
    db.execute("UPDATE reviews SET is_hidden = true WHERE rating = 2")  # moderated: not shown or counted

    response = client.get("/v1/services/pipe-fix/reviews", params={"limit": 2})
    assert response.status_code == 200
    body = response.json()
    assert body["summary"] == {"average": 4.67, "count": 3, "breakdown": {"5": 2, "4": 1, "3": 0, "2": 0, "1": 0}}
    assert body["total"] == 3 and [r["author"] for r in body["items"]] == ["Asha M.", "Rahul"]  # newest first
    assert body["items"][0]["rating"] == 5 and body["items"][0]["comment"] == "Comment 1"
    more = client.get("/v1/services/pipe-fix/reviews", params={"limit": 2, "offset": 2}).json()
    assert [r["author"] for r in more["items"]] == ["Fathima B."]
    # the service's rating is kept in step by the database
    service = client.get("/v1/services/pipe-fix").json()
    assert service["rating"] == 4.67 and service["reviews"] == 3


def test_reviews_empty_and_unknown(client, catalogue):
    body = client.get("/v1/services/deep-clean/reviews").json()
    assert body["summary"]["count"] == 0 and body["summary"]["average"] == 0 and body["items"] == []
    assert client.get("/v1/services/old-service/reviews").status_code == 404
    assert client.get("/v1/services/pipe-fix/reviews", params={"limit": 51}).status_code == 422


# --- time slots -----------------------------------------------------------------


@pytest.fixture
def at(monkeypatch):
    """Freeze the clock at a Kozhikode (IST) time."""

    def freeze(hour, minute=0, day=dt.date(2026, 12, 14)):
        moment = dt.datetime.combine(day, dt.time(hour, minute), IST)
        monkeypatch.setattr(catalogue_service, "utcnow", lambda: moment.astimezone(dt.UTC))
        return day

    return freeze


def availability(response):
    return {slot["label"]: slot["available"] for slot in response.json()["slots"]}


def test_today_hides_started_slots(client, at):
    today = at(12, 30)
    response = client.get("/v1/time-slots")
    assert response.status_code == 200
    assert response.json()["date"] == today.isoformat()
    assert availability(response) == {
        "Express (Within 60 mins)": True,
        "09:00 AM - 11:00 AM": False,
        "11:00 AM - 01:00 PM": False,
        "02:00 PM - 04:00 PM": True,
        "04:00 PM - 06:00 PM": True,
        "06:00 PM - 08:00 PM": True,
    }
    slot = response.json()["slots"][1]
    assert slot["startsAt"] == "09:00:00" and slot["endsAt"] == "11:00:00" and slot["isExpress"] is False


def test_express_ends_with_the_day(client, at):
    at(20, 30)
    assert not any(availability(client.get("/v1/time-slots")).values())


def test_future_date(client, at):
    today = at(21, 0)
    tomorrow = (today + dt.timedelta(days=1)).isoformat()
    slots = availability(client.get("/v1/time-slots", params={"date": tomorrow}))
    assert slots.pop("Express (Within 60 mins)") is False  # express is same-day only
    assert all(slots.values())


@pytest.mark.parametrize("days", [-1, 31])
def test_date_out_of_range(client, at, days):
    today = at(10, 0)
    response = client.get("/v1/time-slots", params={"date": (today + dt.timedelta(days=days)).isoformat()})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_date"


def test_ist_date_is_used(client, at):
    # 00:30 IST on the 15th is still the 14th in UTC; "today" must be the 15th.
    today = at(0, 30, day=dt.date(2026, 12, 15))
    assert client.get("/v1/time-slots").json()["date"] == today.isoformat()


def reasons(response):
    return {slot["label"]: slot["reason"] for slot in response.json()["slots"]}


def test_service_slots_by_time(client, catalogue, at):
    at(12, 30)
    response = client.get("/v1/services/pipe-fix/time-slots")
    assert response.status_code == 200
    assert reasons(response) == {
        "Express (Within 60 mins)": None,
        "09:00 AM - 11:00 AM": "past",
        "11:00 AM - 01:00 PM": "past",
        "02:00 PM - 04:00 PM": None,
        "04:00 PM - 06:00 PM": None,
        "06:00 PM - 08:00 PM": None,
    }
    tomorrow = (TODAY + dt.timedelta(days=1)).isoformat()
    assert reasons(client.get("/v1/services/pipe-fix/time-slots", params={"date": tomorrow}))[
        "Express (Within 60 mins)"] == "express_today_only"
    assert client.get("/v1/services/nope/time-slots").status_code == 404


def test_service_without_same_day_bookings(client, catalogue):
    today = reasons(client.get("/v1/services/sofa-clean/time-slots"))
    # 10:00: the 9-11 slot has started; the rest are ahead but not bookable today
    assert today.pop("09:00 AM - 11:00 AM") == "past"
    assert set(today.values()) == {"no_same_day"}
    tomorrow = (TODAY + dt.timedelta(days=1)).isoformat()
    assert reasons(client.get("/v1/services/sofa-clean/time-slots", params={"date": tomorrow}))[
        "02:00 PM - 04:00 PM"] is None


def test_individual_is_full_after_one_booking(client, db, catalogue):
    who = customer(db, 1)
    add_booking(db, "pipe-fix", TODAY, "02:00 PM - 04:00 PM", customer_id=who)
    add_booking(db, "pipe-fix", TODAY, "04:00 PM - 06:00 PM", customer_id=who, status="cancelled")
    slots = reasons(client.get("/v1/services/pipe-fix/time-slots"))
    assert slots["02:00 PM - 04:00 PM"] == "full"
    assert slots["04:00 PM - 06:00 PM"] is None  # cancelled bookings free the slot
    # another day is not affected
    tomorrow = (TODAY + dt.timedelta(days=1)).isoformat()
    assert reasons(client.get("/v1/services/pipe-fix/time-slots", params={"date": tomorrow}))[
        "02:00 PM - 04:00 PM"] is None


def test_agency_capacity_is_its_staff_count(client, db, catalogue):
    db.execute("UPDATE partners SET staff_count = 2 WHERE id = %s", (catalogue["cleaners"],))
    who = customer(db, 1)
    add_booking(db, "deep-clean", TODAY, "02:00 PM - 04:00 PM", customer_id=who)
    assert reasons(client.get("/v1/services/deep-clean/time-slots"))["02:00 PM - 04:00 PM"] is None
    # a booking of another service from the same agency uses the same people
    db.execute("UPDATE services SET available_today = true WHERE slug = 'sofa-clean'")
    add_booking(db, "sofa-clean", TODAY, "02:00 PM - 04:00 PM", customer_id=who)
    assert reasons(client.get("/v1/services/deep-clean/time-slots"))["02:00 PM - 04:00 PM"] == "full"


def test_available_today_follows_open_slots(client, db, catalogue, at):
    url = "/v1/cities/kozhikode/services"
    assert slugs(client.get(url, params={"availableToday": "true"})) == ["deep-clean", "pipe-fix"]

    # the plumber (1 person) is booked in every slot still open today
    who = customer(db, 1)
    for label in ["Express (Within 60 mins)", "11:00 AM - 01:00 PM", "02:00 PM - 04:00 PM",
                  "04:00 PM - 06:00 PM", "06:00 PM - 08:00 PM"]:
        add_booking(db, "pipe-fix", TODAY, label, customer_id=who)
    assert slugs(client.get(url, params={"availableToday": "true"})) == ["deep-clean"]
    assert client.get("/v1/services/pipe-fix").json()["availableToday"] is False

    # after the last slot of the day nothing is available today
    at(20, 30)
    assert slugs(client.get(url, params={"availableToday": "true"})) == []
    assert not any(item["availableToday"] for item in client.get(url).json()["items"])


# --- demo data ------------------------------------------------------------------


def test_demo_catalogue_loads(db):
    """db/demo/*.sql apply cleanly in order (rolled back afterwards)."""
    with db.transaction(force_rollback=True):
        for name in ["001_demo_catalogue.sql", "002_demo_areas_reviews.sql"]:
            db.execute((DB_DIR / "demo" / name).read_text(encoding="utf-8"))
        rows = db.execute("SELECT id, reviews FROM catalogue_services ORDER BY id").fetchall()
        assert len(rows) == 13 and rows[0]["id"] == "ac-foam-wash"
        assert all(3 <= row["reviews"] <= 6 for row in rows)
        areas = db.execute(
            """
            SELECT count(*) AS n FROM partner_service_areas a JOIN partners p ON p.id = a.partner_id
             WHERE p.business_name = 'Zamorin Car & Sofa Spa'
            """
        ).fetchone()["n"]
        assert areas == 3
