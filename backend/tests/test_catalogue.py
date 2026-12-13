"""Public catalogue: /categories, /cities/{city}/services, /services/{slug}, /time-slots."""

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


@pytest.fixture
def catalogue(db):
    cleaners = add_partner(db, 1, name="Malabar Cleaners")
    plumber = add_partner(db, 2, name="Shaji Plumbing", provider_type="individual", locality="West Hill")
    pending = add_partner(db, 3, name="Not Yet Verified", status="pending")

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
    assert slugs(client.get(url, params={"locality": localities["West Hill"]})) == ["pipe-fix"]
    assert slugs(client.get(url, params={"locality": localities["Kovoor"]})) == []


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


@pytest.mark.parametrize("slug", ["old-service", "deleted-service", "pending-partner-service", "nope"])
def test_unlisted_service_is_not_found(client, catalogue, slug):
    response = client.get(f"/v1/services/{slug}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "service_not_found"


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


# --- demo data ------------------------------------------------------------------


def test_demo_catalogue_loads(db):
    """db/demo/001_demo_catalogue.sql applies cleanly (rolled back afterwards)."""
    sql = (DB_DIR / "demo" / "001_demo_catalogue.sql").read_text(encoding="utf-8")
    with db.transaction(force_rollback=True):
        db.execute(sql)
        rows = db.execute("SELECT id FROM catalogue_services ORDER BY id").fetchall()
        assert len(rows) == 8 and rows[0]["id"] == "ac-foam-wash"
