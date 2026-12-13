"""Public service catalogue: categories, services and time slots.

Only services that customers may book are listed: active, not deleted, from a
verified partner, in a live city (the `catalogue_services` view, migration 033).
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

# Columns shared by the list and the detail (ServiceOut); `v` is the catalogue_services view.
_SERVICE_COLUMNS = """
    v.id, v.name, v.category, sc.code AS category_code, v.provider_name, v.provider_type, v.location,
    v.price::float8 AS price, v.duration, s.duration_minutes, v.rating::float8 AS rating, v.reviews,
    v.available_today, v.tag, v.description, v.inclusions
"""
_SERVICE_FROM = """
    FROM catalogue_services v
    JOIN services s            ON s.id = v.service_uuid
    JOIN service_categories sc ON sc.id = s.category_id
    JOIN partners p            ON p.id = s.partner_id
"""

MAX_DAYS_AHEAD = 30


def utcnow() -> dt.datetime:
    """The current time (tests replace this)."""
    return dt.datetime.now(dt.UTC)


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
    params: dict[str, Any] = {"city_id": city["id"], "limit": limit, "offset": offset}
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
        where.append("p.base_locality_id = %(locality_id)s")  # where the provider is based
        params["locality_id"] = locality_id
    if available_today is not None:
        where.append("v.available_today = %(available_today)s")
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
    return {"items": await cursor.fetchall(), "total": total, "limit": limit, "offset": offset}


async def get_service(conn: AsyncConnection, slug: str) -> dict[str, Any]:
    row = await (
        await conn.execute(
            f"""
            SELECT {_SERVICE_COLUMNS}, v.city, v.city_slug,
                   p.business_name, initcap(p.provider_type::text) AS partner_type, v.location AS partner_locality,
                   p.rating_avg::float8 AS partner_rating, p.rating_count, p.experience_years, p.staff_count, p.joined_at
              {_SERVICE_FROM}
             WHERE v.id = %s
            """,
            (slug,),
        )
    ).fetchone()
    if row is None:
        raise ApiError(404, "service_not_found", "This service is not available")
    provider = {
        "name": row.pop("business_name"),
        "type": row.pop("partner_type"),
        "locality": row.pop("partner_locality"),
        "rating": row.pop("partner_rating"),
        "rating_count": row.pop("rating_count"),
        "experience_years": row.pop("experience_years"),
        "staff_count": row.pop("staff_count"),
        "joined_at": row.pop("joined_at"),
    }
    return {**row, "provider": provider}


async def list_time_slots(conn: AsyncConnection, city_slug: str, date: dt.date | None) -> dict[str, Any]:
    """Slots for `date` (default: today in the city). On today, a slot that has
    already started can't be booked; Express ("within 60 mins") is only for
    today, until the last slot of the day ends."""
    city = await _live_city(conn, city_slug)
    local_now = utcnow().astimezone(ZoneInfo(city["timezone"]))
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
            slot["available"] = date == today and last_end is not None and now_time < last_end
        else:
            slot["available"] = date > today or slot["starts_at"] > now_time
    return {"date": date, "slots": slots}
