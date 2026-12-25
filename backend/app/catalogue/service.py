"""Public service catalogue: categories, services, reviews and time slots.

Only services that customers may book are listed: active, not deleted, from a
verified partner, in a live city (the `catalogue_services` view, migration 033).

Slot capacity: a partner can take as many bookings in one time slot as it has
people (an individual: 1, an agency: its staff count). Cancelled bookings do
not count; the new slot of a pending reschedule request does (partner_slot_holds).
"Available today" means the service takes same-day bookings and at
least one of today's slots has not started yet and still has room.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal
from zoneinfo import ZoneInfo

from psycopg import AsyncConnection

from app.errors import ApiError

Sort = Literal["rating", "popular", "price_asc", "price_desc"]
ProviderType = Literal["agency", "individual"]

_ORDER_BY: dict[str, str] = {
    "rating": "rating DESC, reviews DESC, name",
    "popular": "reviews DESC, rating DESC, name",
    "price_asc": "price ASC, rating DESC, name",
    "price_desc": "price DESC, rating DESC, name",
}

MAX_DAYS_AHEAD = 30
MORE_FROM_PROVIDER = 4

# --- SQL pieces (aliases: v = catalogue_services, s = services, p = partners, ci = cities) ---

# Bookings one partner can take in the same slot.
_CAPACITY_SQL = "(CASE WHEN p.provider_type = 'agency' THEN COALESCE(p.staff_count, 1) ELSE 1 END)"

# The city's local time for the moment passed in %(now)s (so tests can freeze the clock).
_LOCAL_NOW_SQL = "(%(now)s::timestamptz AT TIME ZONE ci.timezone)"

_AVAILABLE_TODAY_SQL = f"""
    (s.available_today AND EXISTS (
        SELECT 1
          FROM time_slots t
         WHERE t.is_active
           AND CASE WHEN t.is_express
                    THEN {_LOCAL_NOW_SQL}::time < (SELECT max(ends_at) FROM time_slots WHERE is_active)
                    ELSE t.starts_at > {_LOCAL_NOW_SQL}::time END
           AND (SELECT count(*)
                  FROM partner_slot_holds h
                 WHERE h.partner_id = p.id
                   AND h.scheduled_date = {_LOCAL_NOW_SQL}::date
                   AND h.time_slot_id = t.id) < {_CAPACITY_SQL}
    ))
"""

# Columns of one service in the list (ServiceOut).
_SERVICE_COLUMNS = f"""
    v.id, v.name, v.category, sc.code AS category_code, v.provider_name, v.provider_type, v.location,
    v.price::float8 AS price, v.duration, s.duration_minutes, v.rating::float8 AS rating, v.reviews,
    {_AVAILABLE_TODAY_SQL} AS available_today, v.tag, v.description, v.inclusions,
    (SELECT ph.url FROM service_photos ph WHERE ph.service_id = s.id
      ORDER BY ph.sort_order, ph.created_at LIMIT 1) AS cover_photo,
    ci.visiting_fee::float8 AS visiting_fee, ci.platform_fee::float8 AS platform_fee, ci.free_cancellation_hours
"""
_SERVICE_FROM = """
    FROM catalogue_services v
    JOIN services s            ON s.id = v.service_uuid
    JOIN service_categories sc ON sc.id = s.category_id
    JOIN partners p            ON p.id = s.partner_id
    JOIN cities ci             ON ci.id = v.city_id
"""


def utcnow() -> dt.datetime:
    """The current time (tests replace this)."""
    return dt.datetime.now(dt.UTC)


def _shape(row: dict[str, Any]) -> dict[str, Any]:
    """Group the city's fee and cancellation columns into `policy`."""
    row["policy"] = {
        "visiting_fee": row.pop("visiting_fee"),
        "platform_fee": row.pop("platform_fee"),
        "free_cancellation_hours": row.pop("free_cancellation_hours"),
    }
    return row


async def _live_city(conn: AsyncConnection, slug: str) -> dict[str, Any]:
    city = await (
        await conn.execute("SELECT id, name, timezone FROM cities WHERE slug = %s AND is_live", (slug,))
    ).fetchone()
    if city is None:
        raise ApiError(404, "city_not_found", "We are not in this city yet")
    return city


async def list_categories(conn: AsyncConnection, city_slug: str) -> list[dict[str, Any]]:
    city = await _live_city(conn, city_slug)
    cursor = await conn.execute(
        """
        SELECT c.code, c.name, c.requires_license,
               (SELECT count(*) FROM catalogue_services v WHERE v.category = c.name AND v.city_id = %s) AS service_count
          FROM service_categories c
         WHERE c.is_active
         ORDER BY c.sort_order, c.name
        """,
        (city["id"],),
    )
    return await cursor.fetchall()


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


async def list_services(
    conn: AsyncConnection,
    city_slug: str,
    *,
    category: str | None,
    q: str | None,
    available_today: bool | None,
    provider_type: ProviderType | None = None,
    locality_id: int | None = None,
    sort: Sort,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    city = await _live_city(conn, city_slug)
    where = ["v.city_id = %(city_id)s"]
    params: dict[str, Any] = {"city_id": city["id"], "limit": limit, "offset": offset, "now": utcnow()}
    if category:
        where.append("sc.code = %(category)s")
        params["category"] = category
    if q and q.strip():
        where.append(
            "(v.name ILIKE %(q)s OR v.provider_name ILIKE %(q)s OR v.category ILIKE %(q)s"
            " OR v.tag ILIKE %(q)s OR v.location ILIKE %(q)s)"
        )
        params["q"] = f"%{_escape_like(q.strip())}%"
    if provider_type:
        where.append("p.provider_type = %(provider_type)s")
        params["provider_type"] = provider_type
    if locality_id is not None:
        # localities the provider takes jobs in (not only where it is based)
        where.append(
            "EXISTS (SELECT 1 FROM partner_service_areas a"
            " WHERE a.partner_id = p.id AND a.locality_id = %(locality_id)s)"
        )
        params["locality_id"] = locality_id
    if available_today is not None:
        where.append(f"{_AVAILABLE_TODAY_SQL} = %(available_today)s")
        params["available_today"] = available_today

    where_sql = " AND ".join(where)
    total = (
        await (await conn.execute(f"SELECT count(*) AS n {_SERVICE_FROM} WHERE {where_sql}", params)).fetchone()
    )["n"]
    cursor = await conn.execute(
        f"SELECT {_SERVICE_COLUMNS} {_SERVICE_FROM} WHERE {where_sql}"
        f" ORDER BY {_ORDER_BY[sort]} LIMIT %(limit)s OFFSET %(offset)s",
        params,
    )
    items = [_shape(row) for row in await cursor.fetchall()]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


async def get_service(conn: AsyncConnection, slug: str) -> dict[str, Any]:
    now = utcnow()
    row = await (
        await conn.execute(
            f"""
            SELECT {_SERVICE_COLUMNS}, v.city, v.city_slug, s.id AS service_uuid, p.id AS partner_uuid,
                   p.business_name, initcap(p.provider_type::text) AS partner_type, v.location AS partner_locality,
                   p.rating_avg::float8 AS partner_rating, p.rating_count, p.experience_years, p.staff_count,
                   p.joined_at,
                   (SELECT count(*) FROM partner_service_areas a WHERE a.partner_id = p.id) AS area_count
              {_SERVICE_FROM}
             WHERE v.id = %(slug)s
            """,
            {"slug": slug, "now": now},
        )
    ).fetchone()
    if row is None:
        raise ApiError(404, "service_not_found", "This service is not available")
    service_uuid, partner_uuid = row.pop("service_uuid"), row.pop("partner_uuid")
    provider = {
        "name": row.pop("business_name"),
        "type": row.pop("partner_type"),
        "locality": row.pop("partner_locality"),
        "rating": row.pop("partner_rating"),
        "rating_count": row.pop("rating_count"),
        "experience_years": row.pop("experience_years"),
        "staff_count": row.pop("staff_count"),
        "joined_at": row.pop("joined_at"),
        "service_area_count": row.pop("area_count"),
    }
    provider["service_areas"] = await (
        await conn.execute(
            """
            SELECT l.id, l.name FROM partner_service_areas a JOIN localities l ON l.id = a.locality_id
             WHERE a.partner_id = %s ORDER BY l.name
            """,
            (partner_uuid,),
        )
    ).fetchall()
    photos = await (
        await conn.execute(
            "SELECT url, caption FROM service_photos WHERE service_id = %s ORDER BY sort_order, created_at",
            (service_uuid,),
        )
    ).fetchall()
    more = await (
        await conn.execute(
            f"""
            SELECT {_SERVICE_COLUMNS} {_SERVICE_FROM}
             WHERE p.id = %(partner)s AND s.id <> %(service)s
             ORDER BY rating DESC, reviews DESC, name
             LIMIT {MORE_FROM_PROVIDER}
            """,
            {"partner": partner_uuid, "service": service_uuid, "now": now},
        )
    ).fetchall()
    return {
        **_shape(row),
        "provider": provider,
        "photos": photos,
        "more_from_provider": [_shape(r) for r in more],
    }


# --- reviews -----------------------------------------------------------------


def _author(full_name: str | None) -> str:
    """'Asha Menon' -> 'Asha M.' (customers' full names are not shown)."""
    parts = (full_name or "").split()
    if not parts:
        return "Need customer"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0].upper()}."


async def list_reviews(conn: AsyncConnection, slug: str, *, limit: int, offset: int) -> dict[str, Any]:
    service = await (
        await conn.execute("SELECT service_uuid FROM catalogue_services WHERE id = %s", (slug,))
    ).fetchone()
    if service is None:
        raise ApiError(404, "service_not_found", "This service is not available")
    service_id = service["service_uuid"]

    counts = await (
        await conn.execute(
            "SELECT rating, count(*) AS n FROM reviews WHERE service_id = %s AND NOT is_hidden GROUP BY rating",
            (service_id,),
        )
    ).fetchall()
    breakdown = {str(stars): 0 for stars in range(5, 0, -1)}
    for c in counts:
        breakdown[str(c["rating"])] = c["n"]
    total = sum(breakdown.values())
    average = round(sum(int(k) * n for k, n in breakdown.items()) / total, 2) if total else 0.0

    cursor = await conn.execute(
        """
        SELECT r.id, r.rating, r.comment, r.created_at, u.full_name
          FROM reviews r
          JOIN users u ON u.id = r.customer_id
         WHERE r.service_id = %s AND NOT r.is_hidden
         ORDER BY r.created_at DESC, r.id
         LIMIT %s OFFSET %s
        """,
        (service_id, limit, offset),
    )
    items = [
        {"id": r["id"], "rating": r["rating"], "comment": r["comment"], "created_at": r["created_at"],
         "author": _author(r["full_name"])}
        for r in await cursor.fetchall()
    ]
    return {
        "summary": {"average": average, "count": total, "breakdown": breakdown},
        "items": items,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


# --- time slots -----------------------------------------------------------------


async def _slots_for_date(conn: AsyncConnection, timezone: str, date: dt.date | None) -> tuple[dt.date, bool, list]:
    """All active slots for `date` (default: today in the city), marked by time alone.

    On today, a slot that has already started can't be booked; Express ("within
    60 mins") is only for today, until the last slot of the day ends.
    Returns (date, is_today, slots)."""
    local_now = utcnow().astimezone(ZoneInfo(timezone))
    today = local_now.date()
    date = date or today
    if date < today:
        raise ApiError(422, "invalid_date", "Choose today or a later date")
    if date > today + dt.timedelta(days=MAX_DAYS_AHEAD):
        raise ApiError(422, "invalid_date", f"Bookings open up to {MAX_DAYS_AHEAD} days ahead")

    cursor = await conn.execute(
        "SELECT id, label, is_express, starts_at, ends_at FROM time_slots WHERE is_active ORDER BY sort_order, id"
    )
    slots = await cursor.fetchall()
    now_time = local_now.time().replace(tzinfo=None)
    last_end = max((s["ends_at"] for s in slots if s["ends_at"]), default=None)
    for slot in slots:
        if slot["is_express"]:
            if date != today:
                slot["available"], slot["reason"] = False, "express_today_only"
            elif last_end is None or now_time >= last_end:
                slot["available"], slot["reason"] = False, "past"
            else:
                slot["available"], slot["reason"] = True, None
        elif date == today and slot["starts_at"] <= now_time:
            slot["available"], slot["reason"] = False, "past"
        else:
            slot["available"], slot["reason"] = True, None
    return date, date == today, slots


async def list_time_slots(conn: AsyncConnection, city_slug: str, date: dt.date | None) -> dict[str, Any]:
    """The city's slots for a date, by time only (no provider)."""
    city = await _live_city(conn, city_slug)
    date, _, slots = await _slots_for_date(conn, city["timezone"], date)
    return {"date": date, "slots": slots}


async def service_time_slots(conn: AsyncConnection, slug: str, date: dt.date | None) -> dict[str, Any]:
    """Slots for one service: also closed when its provider is full in that slot,
    or (today) when the service does not take same-day bookings."""
    service = await (
        await conn.execute(
            f"""
            SELECT s.available_today AS same_day, p.id AS partner_id, ci.timezone, {_CAPACITY_SQL} AS capacity
              {_SERVICE_FROM}
             WHERE v.id = %(slug)s
            """,
            {"slug": slug},
        )
    ).fetchone()
    if service is None:
        raise ApiError(404, "service_not_found", "This service is not available")
    date, is_today, slots = await _slots_for_date(conn, service["timezone"], date)

    booked = {
        r["time_slot_id"]: r["n"]
        for r in await (
            await conn.execute(
                """
                SELECT time_slot_id, count(*) AS n
                  FROM partner_slot_holds
                 WHERE partner_id = %s AND scheduled_date = %s
                 GROUP BY time_slot_id
                """,
                (service["partner_id"], date),
            )
        ).fetchall()
    }
    for slot in slots:
        if not slot["available"]:
            continue
        if is_today and not service["same_day"]:
            slot["available"], slot["reason"] = False, "no_same_day"
        elif booked.get(slot["id"], 0) >= service["capacity"]:
            slot["available"], slot["reason"] = False, "full"
    return {"date": date, "slots": slots}


async def similar_services(
    conn: AsyncConnection, *, category_id: int, city_id: int, locality_id: int,
    exclude_partner: Any, exclude_owner: Any, limit: int = 30,
) -> list[dict[str, Any]]:
    """Listed services of the same category from other partners who serve `locality_id`,
    best rated first (for "other providers" after a decline)."""
    cursor = await conn.execute(
        f"""
        SELECT {_SERVICE_COLUMNS} {_SERVICE_FROM}
         WHERE s.category_id = %(category)s AND v.city_id = %(city)s
           AND p.id <> %(partner)s AND p.owner_user_id <> %(owner)s
           AND EXISTS (SELECT 1 FROM partner_service_areas a
                        WHERE a.partner_id = p.id AND a.locality_id = %(locality)s)
         ORDER BY rating DESC, reviews DESC, name
         LIMIT %(limit)s
        """,
        {"category": category_id, "city": city_id, "partner": exclude_partner, "owner": exclude_owner,
         "locality": locality_id, "limit": limit, "now": utcnow()},
    )
    return [_shape(row) for row in await cursor.fetchall()]


async def slot_open(conn: AsyncConnection, timezone: str, date: dt.date, slot_id: int) -> bool:
    """Whether a date + slot can still be booked by time alone (not started, within range)."""
    try:
        _, _, slots = await _slots_for_date(conn, timezone, date)
    except ApiError:
        return False
    return any(s["id"] == slot_id and s["available"] for s in slots)
