"""Bookings: customers book and cancel; the service's partner accepts, declines,
starts (with the customer's 4-digit code) and completes.

Flow
----
1. Customer books -> status 'searching' ("Waiting for provider"), and one offer
   goes to the partner who owns the service. The slot is held at once (it counts
   towards the partner's capacity).
2. The partner has the city's `offer_timeout_minutes` (15), or until the slot
   starts if sooner, to accept. Decline or no answer -> 'cancelled'
   (cancel_code 'declined' / 'no_response'); the slot is free again.
3. Accepted -> 'accepted' ("Confirmed"). The partner now sees the address and phone.
4. The partner types the customer's start code -> 'in_progress', then completes
   -> 'completed' ("Pay after service" becomes 'collected').
5. The customer can cancel while 'searching' or 'accepted'. Inside the free
   cancellation window it is allowed but marked `late_cancellation`.
6. The customer can change the date and slot up to 2 times (migration 037).
   While 'searching' it applies at once and the answer window starts again;
   once 'accepted' it is a request the partner accepts or declines (no answer =
   expired), allowed until the free-cancellation time. The old time stays until
   the partner accepts; the new slot is held meanwhile.
7. A completed booking can be rated (1-5 stars, optional comment) and the
   review edited for 30 days.

All times come from `catalogue.service.utcnow()` so tests can freeze the clock.
"""

from __future__ import annotations

import datetime as dt
import secrets
import uuid
from typing import Any, Literal
from zoneinfo import ZoneInfo

from psycopg import AsyncConnection

from app.catalogue import service as catalogue
from app.errors import ApiError

PaymentMethod = Literal["pay_now", "pay_after"]
CustomerView = Literal["upcoming", "past"]
PartnerTab = Literal["new", "upcoming", "completed", "cancelled"]

MAX_START_CODE_ATTEMPTS = 5
EXPRESS_ARRIVAL = dt.timedelta(minutes=60)
MAX_RESCHEDULES = 2
REVIEW_EDIT_WINDOW = dt.timedelta(days=30)
MAX_ALTERNATIVES = 5


def _now() -> dt.datetime:
    return catalogue.utcnow()


async def _set_actor(conn: AsyncConnection, actor: str, user_id: uuid.UUID | None) -> None:
    """Who changed the booking, for booking_events (only inside a transaction)."""
    await conn.execute("SELECT set_config('app.actor_type', %s, true), set_config('app.actor_user_id', %s, true)",
                       (actor, str(user_id) if user_id else ""))


# --- automatic decline ------------------------------------------------------------


async def expire_offers(conn: AsyncConnection, now: dt.datetime | None = None) -> int:
    """Close offers the partner did not answer in time and cancel their bookings
    ('no_response'), and expire unanswered reschedule requests (the booking keeps
    its old time). Returns how many bookings were cancelled."""
    now = now or _now()
    async with conn.transaction():
        await _set_actor(conn, "system", None)
        await conn.execute(
            """
            UPDATE booking_reschedules SET status = 'expired', responded_at = %(now)s
             WHERE status = 'pending' AND expires_at <= %(now)s
            """,
            {"now": now},
        )
        cursor = await conn.execute(
            """
            WITH expired AS (
                UPDATE booking_offers
                   SET status = 'expired', responded_at = %(now)s
                 WHERE status = 'offered' AND expires_at <= %(now)s
             RETURNING booking_id
            )
            UPDATE bookings b
               SET status = 'cancelled', cancelled_at = %(now)s, cancelled_by = 'system',
                   cancel_code = 'no_response', cancel_reason = 'The provider did not respond in time'
             WHERE b.id IN (SELECT booking_id FROM expired) AND b.status = 'searching'
            RETURNING b.id
            """,
            {"now": now},
        )
        return len(await cursor.fetchall())


# --- reading -----------------------------------------------------------------

_BOOKING_SELECT = """
    SELECT b.id, b.code, b.status::text AS status, b.cancel_code, b.cancel_reason, b.late_cancellation,
           b.cancelled_by::text AS cancelled_by,
           s.slug AS service_slug, b.service_name, sc.name AS category, sc.code AS category_code,
           p.id AS partner_id, p.business_name AS provider_name, initcap(p.provider_type::text) AS provider_type,
           p.owner_user_id AS partner_owner_id, p.phone::text AS provider_phone,
           b.service_id, b.category_id, b.city_id, b.locality_id, b.address_id, b.reschedule_count,
           b.scheduled_date, t.id AS slot_id, t.label AS slot_label, t.is_express, t.starts_at, t.ends_at,
           b.location_type::text AS location_type, b.address_text, l.name AS locality, b.notes,
           b.contact_phone::text AS contact_phone,
           b.amount::float8 AS amount, b.visiting_fee::float8 AS visiting_fee,
           b.platform_fee::float8 AS platform_fee, b.total_amount::float8 AS total_amount,
           b.partner_earning::float8 AS partner_earning,
           b.payment_method::text AS payment_method, b.payment_status::text AS payment_status,
           b.start_otp, b.start_otp_attempts,
           b.customer_id, cu.full_name AS customer_name,
           tm.name AS assigned_member, tm.phone::text AS member_phone,
           ci.timezone, ci.free_cancellation_hours, ci.offer_timeout_minutes,
           rv.rating AS review_rating, rv.comment AS review_comment,
           rv.created_at AS review_created_at, rv.updated_at AS review_updated_at,
           o.expires_at AS respond_by,
           b.created_at, b.accepted_at, b.started_at, b.completed_at, b.cancelled_at
      FROM bookings b
      JOIN services s             ON s.id = b.service_id
      JOIN partners p             ON p.id = s.partner_id
      JOIN service_categories sc  ON sc.id = b.category_id
      JOIN time_slots t           ON t.id = b.time_slot_id
      JOIN cities ci              ON ci.id = b.city_id
      JOIN users cu               ON cu.id = b.customer_id
      LEFT JOIN localities l      ON l.id = b.locality_id
      LEFT JOIN team_members tm   ON tm.id = b.assigned_member_id
      LEFT JOIN booking_offers o  ON o.booking_id = b.id AND o.partner_id = p.id AND o.status = 'offered'
      LEFT JOIN reviews rv        ON rv.booking_id = b.id
"""

_UPCOMING = ("searching", "accepted", "in_progress")


def _slot_start(row: dict[str, Any]) -> dt.datetime:
    """When the professional is due: the slot start in city time (Express: an hour after booking)."""
    if row["is_express"] or row["starts_at"] is None:
        return row["created_at"] + EXPRESS_ARRIVAL
    local = dt.datetime.combine(row["scheduled_date"], row["starts_at"], ZoneInfo(row["timezone"]))
    return local.astimezone(dt.UTC)


def _free_cancellation_until(row: dict[str, Any]) -> dt.datetime:
    return _slot_start(row) - dt.timedelta(hours=row["free_cancellation_hours"])


def _common(row: dict[str, Any], reschedules: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "code": row["code"],
        "status": row["status"],
        "cancel_code": row["cancel_code"],
        "cancel_reason": row["cancel_reason"],
        "late_cancellation": row["late_cancellation"],
        "service": {
            "id": row["service_slug"], "name": row["service_name"],
            "category": row["category"], "category_code": row["category_code"],
        },
        "scheduled_date": row["scheduled_date"],
        "time_slot": {
            "id": row["slot_id"], "label": row["slot_label"], "is_express": row["is_express"],
            "starts_at": row["starts_at"], "ends_at": row["ends_at"],
        },
        "notes": row["notes"],
        "price": {
            "amount": row["amount"], "visiting_fee": row["visiting_fee"],
            "platform_fee": row["platform_fee"], "total": row["total_amount"],
        },
        "payment_method": row["payment_method"],
        "payment_status": row["payment_status"],
        "assigned_member": row["assigned_member"],
        "respond_by": row["respond_by"] if row["status"] == "searching" else None,
        "created_at": row["created_at"],
        "accepted_at": row["accepted_at"],
        "started_at": row["started_at"],
        "completed_at": row["completed_at"],
        "cancelled_at": row["cancelled_at"],
        "reschedules": reschedules,
        "pending_reschedule": next((r for r in reschedules if r["status"] == "pending"), None),
    }


def _reschedule_block(row: dict[str, Any], reschedules: list[dict[str, Any]], now: dt.datetime) -> str | None:
    """Why the customer can't change the time now (an error code), or None if they can."""
    if row["status"] not in ("searching", "accepted"):
        return "cannot_reschedule"
    if any(r["status"] == "pending" for r in reschedules):
        return "reschedule_pending"
    if row["reschedule_count"] >= MAX_RESCHEDULES:
        return "reschedule_limit"
    if row["status"] == "accepted" and now > _free_cancellation_until(row):
        return "reschedule_closed"
    return None


def _review_open(row: dict[str, Any], now: dt.datetime) -> bool:
    return row["status"] == "completed" and now <= row["completed_at"] + REVIEW_EDIT_WINDOW


def _customer_view(row: dict[str, Any], reschedules: list[dict[str, Any]], now: dt.datetime) -> dict[str, Any]:
    can_cancel = row["status"] in ("searching", "accepted")
    # the provider's phone (and the assigned member's) while the job is on
    on_job = row["status"] in ("accepted", "in_progress")
    review = None
    if row["review_rating"] is not None:
        review = {
            "rating": row["review_rating"], "comment": row["review_comment"],
            "created_at": row["review_created_at"], "updated_at": row["review_updated_at"],
            "editable_until": row["completed_at"] + REVIEW_EDIT_WINDOW,
        }
    return {
        **_common(row, reschedules),
        "provider": {
            "name": row["provider_name"], "type": row["provider_type"],
            "phone": row["provider_phone"] if on_job else None,
            "member_phone": row["member_phone"] if on_job else None,
        },
        "address": {"id": row["address_id"], "location_type": row["location_type"], "text": row["address_text"],
                    "locality": row["locality"]},
        "contact_phone": row["contact_phone"],
        # the customer reads this out to the professional to start the job
        "start_otp": row["start_otp"] if row["status"] in _UPCOMING else None,
        "can_cancel": can_cancel,
        "free_cancellation_until": _free_cancellation_until(row) if can_cancel else None,
        "can_reschedule": _reschedule_block(row, reschedules, now) is None,
        "reschedules_left": max(0, MAX_RESCHEDULES - row["reschedule_count"]),
        "review": review,
        "can_review": _review_open(row, now),
    }


def _first_name(full_name: str | None) -> str:
    return (full_name or "").split()[0] if (full_name or "").split() else "Customer"


def _partner_view(row: dict[str, Any], reschedules: list[dict[str, Any]]) -> dict[str, Any]:
    # address and phone only once the partner has taken the job
    revealed = row["status"] in ("accepted", "in_progress", "completed")
    return {
        **_common(row, reschedules),
        "customer": {
            "name": row["customer_name"] or "Customer" if revealed else _first_name(row["customer_name"]),
            "phone": row["contact_phone"] if revealed else None,
            "address": row["address_text"] if revealed else None,
            "location_type": row["location_type"],
            "locality": row["locality"],
        },
        "partner_earning": row["partner_earning"],
        "start_code_attempts_left": max(0, MAX_START_CODE_ATTEMPTS - row["start_otp_attempts"]),
    }


async def _reschedules(conn: AsyncConnection, booking_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[dict[str, Any]]]:
    """Reschedules of these bookings, oldest first, by booking id."""
    found: dict[uuid.UUID, list[dict[str, Any]]] = {booking_id: [] for booking_id in booking_ids}
    if not booking_ids:
        return found
    cursor = await conn.execute(
        """
        SELECT r.booking_id, r.status, r.from_date, f.label AS from_slot, r.to_date, t.label AS to_slot,
               r.to_slot_id, r.requested_at, CASE WHEN r.status = 'pending' THEN r.expires_at END AS respond_by,
               r.responded_at, r.reason
          FROM booking_reschedules r
          JOIN time_slots f ON f.id = r.from_slot_id
          JOIN time_slots t ON t.id = r.to_slot_id
         WHERE r.booking_id = ANY(%s)
         ORDER BY r.id
        """,
        (booking_ids,),
    )
    for r in await cursor.fetchall():
        found[r.pop("booking_id")].append(r)
    return found


async def _customer_views(conn: AsyncConnection, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = _now()
    reschedules = await _reschedules(conn, [row["id"] for row in rows])
    return [_customer_view(row, reschedules[row["id"]], now) for row in rows]


async def _partner_views(conn: AsyncConnection, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    reschedules = await _reschedules(conn, [row["id"] for row in rows])
    return [_partner_view(row, reschedules[row["id"]]) for row in rows]


async def _events(conn: AsyncConnection, booking_id: uuid.UUID) -> list[dict[str, Any]]:
    cursor = await conn.execute(
        """
        SELECT to_status::text AS status, actor_type::text AS actor, created_at AS at, note
          FROM booking_events WHERE booking_id = %s ORDER BY created_at, id
        """,
        (booking_id,),
    )
    return await cursor.fetchall()


def _not_found() -> ApiError:
    return ApiError(404, "booking_not_found", "We couldn't find this booking")


async def _customer_booking(conn: AsyncConnection, user_id: uuid.UUID, code: str, *, lock: bool = False):
    row = await (
        await conn.execute(
            _BOOKING_SELECT + " WHERE b.code = %s AND b.customer_id = %s" + (" FOR UPDATE OF b" if lock else ""),
            (code, user_id),
        )
    ).fetchone()
    if row is None:
        raise _not_found()
    return row


async def list_customer_bookings(
    conn: AsyncConnection, user_id: uuid.UUID, *, view: CustomerView, limit: int, offset: int
) -> dict[str, Any]:
    await expire_offers(conn)
    if view == "upcoming":
        where, order = "b.status = ANY(%(statuses)s)", "b.scheduled_date, t.sort_order, b.created_at"
    else:
        where, order = "NOT (b.status = ANY(%(statuses)s))", "b.scheduled_date DESC, t.sort_order DESC, b.created_at DESC"
    params = {"user": user_id, "statuses": list(_UPCOMING), "limit": limit, "offset": offset}
    total = (
        await (
            await conn.execute(
                f"SELECT count(*) AS n FROM bookings b WHERE b.customer_id = %(user)s AND {where}", params
            )
        ).fetchone()
    )["n"]
    cursor = await conn.execute(
        _BOOKING_SELECT + f" WHERE b.customer_id = %(user)s AND {where} ORDER BY {order} LIMIT %(limit)s OFFSET %(offset)s",
        params,
    )
    items = await _customer_views(conn, await cursor.fetchall())
    return {"items": items, "total": total, "limit": limit, "offset": offset}


async def get_customer_booking(conn: AsyncConnection, user_id: uuid.UUID, code: str) -> dict[str, Any]:
    await expire_offers(conn)
    row = await _customer_booking(conn, user_id, code)
    (view,) = await _customer_views(conn, [row])
    return {**view, "events": await _events(conn, row["id"])}


# --- booking ---------------------------------------------------------------------


def _address_text(a: dict[str, Any]) -> str:
    parts = [a["line1"], a["line2"], a["landmark"] and f"Near {a['landmark']}", a["locality"],
             a["city"] + (f" {a['pincode']}" if a["pincode"] else "")]
    return ", ".join(p for p in parts if p)


async def create_booking(
    conn: AsyncConnection,
    user_id: uuid.UUID,
    *,
    service_slug: str,
    date: dt.date,
    time_slot_id: int,
    address_id: uuid.UUID,
    notes: str,
    payment_method: PaymentMethod,
) -> dict[str, Any]:
    now = _now()
    await expire_offers(conn, now)  # free slots held by unanswered bookings first
    async with conn.transaction():
        await _set_actor(conn, "customer", user_id)
        user = await (
            await conn.execute("SELECT phone::text AS phone FROM users WHERE id = %s", (user_id,))
        ).fetchone()
        if not user or not user["phone"]:
            raise ApiError(422, "phone_required", "Add your mobile number before booking",
                           field="phone")

        service = await (
            await conn.execute(
                """
                SELECT s.id, s.name, s.category_id, s.price, p.id AS partner_id, p.commission_rate, p.owner_user_id,
                       ci.id AS city_id, ci.timezone, ci.visiting_fee, ci.platform_fee, ci.offer_timeout_minutes
                  FROM catalogue_services v
                  JOIN services s  ON s.id = v.service_uuid
                  JOIN partners p  ON p.id = s.partner_id
                  JOIN cities ci   ON ci.id = v.city_id
                 WHERE v.id = %s
                """,
                (service_slug,),
            )
        ).fetchone()
        if service is None:
            raise ApiError(404, "service_not_found", "This service is not available")
        if service["owner_user_id"] == user_id:
            raise ApiError(422, "own_service", "You can't book your own service")

        address = await (
            await conn.execute(
                """
                SELECT a.location_type, a.line1, a.line2, a.landmark, a.pincode, a.locality_id, a.city_id,
                       a.latitude, a.longitude, l.name AS locality, c.name AS city
                  FROM addresses a
                  JOIN cities c          ON c.id = a.city_id
                  LEFT JOIN localities l ON l.id = a.locality_id
                 WHERE a.id = %s AND a.user_id = %s
                """,
                (address_id, user_id),
            )
        ).fetchone()
        if address is None:
            raise ApiError(404, "address_not_found", "Choose one of your saved addresses", field="addressId")
        if address["city_id"] != service["city_id"]:
            raise ApiError(422, "area_not_served", "This provider doesn't work in that city", field="addressId")
        serves = await (
            await conn.execute(
                "SELECT 1 FROM partner_service_areas WHERE partner_id = %s AND locality_id = %s",
                (service["partner_id"], address["locality_id"]),
            )
        ).fetchone()
        if serves is None:
            raise ApiError(422, "area_not_served", "This provider doesn't work in your area yet", field="addressId")

        # One booking at a time per partner, so two customers can't take the last place in a slot.
        await conn.execute("SELECT 1 FROM partners WHERE id = %s FOR UPDATE", (service["partner_id"],))
        slots = await catalogue.service_time_slots(conn, service_slug, date)
        slot = next((s for s in slots["slots"] if s["id"] == time_slot_id), None)
        if slot is None:
            raise ApiError(422, "invalid_time_slot", "Choose one of the listed time slots", field="timeSlotId")
        if not slot["available"]:
            messages = {
                "full": "The provider is fully booked in this slot. Please pick another time.",
                "past": "This time slot has already started. Please pick a later one.",
                "no_same_day": "This service takes bookings from tomorrow.",
                "express_today_only": "Express is only for today.",
            }
            raise ApiError(409, "slot_unavailable", messages.get(slot["reason"], "This slot can't be booked"),
                           reason=slot["reason"])

        # The partner must answer within the timeout, or before the slot starts if sooner.
        respond_by = now + dt.timedelta(minutes=service["offer_timeout_minutes"])
        if not slot["is_express"]:
            start = dt.datetime.combine(slots["date"], slot["starts_at"], ZoneInfo(service["timezone"]))
            respond_by = min(respond_by, start.astimezone(dt.UTC))

        booking = await (
            await conn.execute(
                """
                INSERT INTO bookings (code, customer_id, service_id, service_name, category_id, amount,
                                      commission_rate, visiting_fee, platform_fee,
                                      scheduled_date, time_slot_id, location_type, address_id, address_text,
                                      city_id, locality_id, latitude, longitude, notes, contact_phone,
                                      payment_method, payment_status, start_otp, created_at)
                VALUES ('KC-' || nextval('booking_code_seq'), %(customer)s, %(service)s, %(name)s, %(category)s,
                        %(price)s, %(commission)s, %(visiting_fee)s, %(platform_fee)s,
                        %(date)s, %(slot)s, %(location_type)s, %(address_id)s, %(address_text)s,
                        %(city)s, %(locality)s, %(lat)s, %(lng)s, %(notes)s, %(phone)s,
                        %(method)s, %(payment_status)s, %(otp)s, %(now)s)
                RETURNING id, code
                """,
                {
                    "customer": user_id, "service": service["id"], "name": service["name"],
                    "category": service["category_id"], "price": service["price"],
                    "commission": service["commission_rate"], "visiting_fee": service["visiting_fee"],
                    "platform_fee": service["platform_fee"], "date": slots["date"], "slot": time_slot_id,
                    "location_type": address["location_type"], "address_id": address_id,
                    "address_text": _address_text(address), "city": service["city_id"],
                    "locality": address["locality_id"], "lat": address["latitude"], "lng": address["longitude"],
                    "notes": notes.strip(), "phone": user["phone"], "method": payment_method,
                    # Pay now: no payment gateway yet, so it stays unpaid ('pending').
                    "payment_status": "pending" if payment_method == "pay_now" else "pay_after_service",
                    "otp": f"{secrets.randbelow(10_000):04d}", "now": now,
                },
            )
        ).fetchone()
        await conn.execute(
            """
            INSERT INTO booking_offers (booking_id, partner_id, offered_at, expires_at)
            VALUES (%s, %s, %s, %s)
            """,
            (booking["id"], service["partner_id"], now, respond_by),
        )
    return await get_customer_booking(conn, user_id, booking["code"])


async def cancel_booking(conn: AsyncConnection, user_id: uuid.UUID, code: str, reason: str | None) -> dict[str, Any]:
    now = _now()
    await expire_offers(conn, now)
    async with conn.transaction():
        await _set_actor(conn, "customer", user_id)
        row = await _customer_booking(conn, user_id, code, lock=True)
        if row["status"] not in ("searching", "accepted"):
            messages = {
                "in_progress": "The job has already started and can't be cancelled",
                "completed": "This booking is already completed",
                "cancelled": "This booking is already cancelled",
            }
            raise ApiError(409, "cannot_cancel", messages[row["status"]], status=row["status"])
        late = row["status"] == "accepted" and now > _free_cancellation_until(row)
        await conn.execute(
            """
            UPDATE booking_offers SET status = 'withdrawn', responded_at = %s
             WHERE booking_id = %s AND status = 'offered'
            """,
            (now, row["id"]),
        )
        await _withdraw_reschedule(conn, row["id"], now)
        await conn.execute(
            """
            UPDATE bookings
               SET status = 'cancelled', cancelled_at = %s, cancelled_by = 'customer', cancel_code = 'customer',
                   cancel_reason = %s, late_cancellation = %s
             WHERE id = %s
            """,
            (now, (reason or "").strip() or None, late, row["id"]),
        )
    return await get_customer_booking(conn, user_id, code)


# --- partner side ---------------------------------------------------------------------


async def partner_of(conn: AsyncConnection, user_id: uuid.UUID) -> dict[str, Any]:
    """The verified partner business this user owns."""
    partner = await (
        await conn.execute(
            "SELECT id, verification_status::text AS status FROM partners WHERE owner_user_id = %s", (user_id,)
        )
    ).fetchone()
    if partner is None:
        raise ApiError(403, "not_a_partner", "Register as a partner to receive jobs")
    if partner["status"] != "verified":
        raise ApiError(403, "partner_not_verified", "Your partner account is waiting for verification")
    return partner


_PARTNER_TABS: dict[str, tuple[str, str]] = {
    "new": ("b.status = 'searching' AND o.expires_at IS NOT NULL", "o.expires_at, b.created_at"),
    "upcoming": ("b.status IN ('accepted', 'in_progress')", "b.scheduled_date, t.sort_order, b.created_at"),
    "completed": ("b.status = 'completed'", "b.completed_at DESC"),
    "cancelled": ("b.status = 'cancelled'", "b.cancelled_at DESC"),
}


async def list_partner_jobs(
    conn: AsyncConnection, user_id: uuid.UUID, *, tab: PartnerTab, limit: int, offset: int
) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    await expire_offers(conn)
    where, order = _PARTNER_TABS[tab]
    params = {"partner": partner["id"], "limit": limit, "offset": offset}
    cursor = await conn.execute(
        _BOOKING_SELECT
        + f" WHERE p.id = %(partner)s AND {where} ORDER BY {order} LIMIT %(limit)s OFFSET %(offset)s",
        params,
    )
    items = await _partner_views(conn, await cursor.fetchall())
    count_sql = (
        "SELECT count(*) AS n FROM bookings b JOIN services s ON s.id = b.service_id"
        " LEFT JOIN booking_offers o ON o.booking_id = b.id AND o.partner_id = s.partner_id AND o.status = 'offered'"
        f" WHERE s.partner_id = %(partner)s AND {where}"
    )
    total = (await (await conn.execute(count_sql, params)).fetchone())["n"]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


async def _partner_job(conn: AsyncConnection, partner_id: uuid.UUID, code: str, *, lock: bool = False):
    row = await (
        await conn.execute(
            _BOOKING_SELECT + " WHERE b.code = %s AND p.id = %s" + (" FOR UPDATE OF b" if lock else ""),
            (code, partner_id),
        )
    ).fetchone()
    if row is None:
        raise ApiError(404, "job_not_found", "We couldn't find this job")
    return row


async def get_partner_job(conn: AsyncConnection, user_id: uuid.UUID, code: str) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    await expire_offers(conn)
    row = await _partner_job(conn, partner["id"], code)
    (view,) = await _partner_views(conn, [row])
    return {**view, "events": await _events(conn, row["id"])}


def _wrong_status(row: dict[str, Any], action: str) -> ApiError:
    if row["status"] == "cancelled" and row["cancel_code"] == "no_response":
        return ApiError(409, "offer_expired", "The time to respond to this booking has passed")
    if row["status"] == "cancelled":
        return ApiError(409, "job_cancelled", "This booking was cancelled", status=row["status"])
    return ApiError(409, "invalid_status", f"This job can't be {action} now", status=row["status"])


async def accept_job(
    conn: AsyncConnection, user_id: uuid.UUID, code: str, member_id: uuid.UUID | None
) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    now = _now()
    await expire_offers(conn, now)
    async with conn.transaction():
        await _set_actor(conn, "partner", user_id)
        row = await _partner_job(conn, partner["id"], code, lock=True)
        if row["status"] != "searching" or row["respond_by"] is None:
            raise _wrong_status(row, "accepted")
        if member_id is not None:
            member = await (
                await conn.execute(
                    "SELECT 1 FROM team_members WHERE id = %s AND partner_id = %s AND is_active",
                    (member_id, partner["id"]),
                )
            ).fetchone()
            if member is None:
                raise ApiError(422, "member_not_found", "Choose one of your active team members", field="memberId")
        await conn.execute(
            "UPDATE booking_offers SET status = 'accepted', responded_at = %s WHERE booking_id = %s AND partner_id = %s",
            (now, row["id"], partner["id"]),
        )
        await conn.execute(
            """
            UPDATE bookings SET status = 'accepted', partner_id = %s, accepted_at = %s, assigned_member_id = %s
             WHERE id = %s
            """,
            (partner["id"], now, member_id, row["id"]),
        )
    return await get_partner_job(conn, user_id, code)


async def decline_job(conn: AsyncConnection, user_id: uuid.UUID, code: str, reason: str | None) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    now = _now()
    await expire_offers(conn, now)
    async with conn.transaction():
        await _set_actor(conn, "partner", user_id)
        row = await _partner_job(conn, partner["id"], code, lock=True)
        if row["status"] != "searching" or row["respond_by"] is None:
            raise _wrong_status(row, "declined")
        await conn.execute(
            "UPDATE booking_offers SET status = 'declined', responded_at = %s WHERE booking_id = %s AND partner_id = %s",
            (now, row["id"], partner["id"]),
        )
        await conn.execute(
            """
            UPDATE bookings SET status = 'cancelled', cancelled_at = %s, cancelled_by = 'partner',
                   cancel_code = 'declined', cancel_reason = %s
             WHERE id = %s
            """,
            (now, (reason or "").strip() or "The provider declined this booking", row["id"]),
        )
    return await get_partner_job(conn, user_id, code)


async def start_job(conn: AsyncConnection, user_id: uuid.UUID, code: str, start_code: str) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    now = _now()
    async with conn.transaction():
        await _set_actor(conn, "partner", user_id)
        row = await _partner_job(conn, partner["id"], code, lock=True)
        if row["status"] != "accepted":
            raise _wrong_status(row, "started")
        today = now.astimezone(ZoneInfo(row["timezone"])).date()
        if today < row["scheduled_date"]:
            raise ApiError(409, "too_early", "This job can be started on its booked date")
        if row["start_otp_attempts"] >= MAX_START_CODE_ATTEMPTS:
            raise ApiError(423, "start_code_locked", "Too many wrong codes. Please contact Need support.")
        if not secrets.compare_digest(start_code, row["start_otp"]):
            attempts = row["start_otp_attempts"] + 1
            await conn.execute("UPDATE bookings SET start_otp_attempts = %s WHERE id = %s", (attempts, row["id"]))
            wrong = ApiError(422, "start_code_invalid", "That code doesn't match. Ask the customer again.",
                             attempts_left=MAX_START_CODE_ATTEMPTS - attempts)
        else:
            wrong = None
            await conn.execute(
                "UPDATE bookings SET status = 'in_progress', started_at = %s WHERE id = %s", (now, row["id"])
            )
            await _withdraw_reschedule(conn, row["id"], now)
    if wrong:
        raise wrong  # raised after the transaction so the attempt count is saved
    return await get_partner_job(conn, user_id, code)


async def complete_job(conn: AsyncConnection, user_id: uuid.UUID, code: str) -> dict[str, Any]:
    partner = await partner_of(conn, user_id)
    now = _now()
    async with conn.transaction():
        await _set_actor(conn, "partner", user_id)
        row = await _partner_job(conn, partner["id"], code, lock=True)
        if row["status"] != "in_progress":
            raise _wrong_status(row, "completed")
        await conn.execute(
            """
            UPDATE bookings
               SET status = 'completed', completed_at = %s,
                   payment_status = CASE WHEN payment_method = 'pay_after' THEN 'collected' ELSE payment_status END
             WHERE id = %s
            """,
            (now, row["id"]),
        )
    return await get_partner_job(conn, user_id, code)


# --- reschedule ---------------------------------------------------------------------

_RESCHEDULE_ERRORS = {
    "cannot_reschedule": "This booking's time can't be changed now",
    "reschedule_pending": "Your earlier time change is still waiting for the provider",
    "reschedule_limit": f"You can change the time of a booking up to {MAX_RESCHEDULES} times",
    "reschedule_closed": "It's too close to the visit to change the time. You can still cancel.",
}

_SLOT_MESSAGES = {
    "full": "The provider is fully booked in this slot. Please pick another time.",
    "past": "This time slot has already started. Please pick a later one.",
    "no_same_day": "This service takes bookings from tomorrow.",
    "express_today_only": "Express is only for today.",
}


async def _withdraw_reschedule(conn: AsyncConnection, booking_id: uuid.UUID, now: dt.datetime) -> None:
    """Close an open time-change request (the booking was cancelled or started)."""
    await conn.execute(
        "UPDATE booking_reschedules SET status = 'withdrawn', responded_at = %s WHERE booking_id = %s AND status = 'pending'",
        (now, booking_id),
    )


async def reschedule_booking(
    conn: AsyncConnection, user_id: uuid.UUID, code: str, *, date: dt.date, time_slot_id: int
) -> dict[str, Any]:
    now = _now()
    await expire_offers(conn, now)
    async with conn.transaction():
        await _set_actor(conn, "customer", user_id)
        row = await _customer_booking(conn, user_id, code, lock=True)
        reschedules = (await _reschedules(conn, [row["id"]]))[row["id"]]
        blocked = _reschedule_block(row, reschedules, now)
        if blocked:
            raise ApiError(409, blocked, _RESCHEDULE_ERRORS[blocked], status=row["status"])
        if (date, time_slot_id) == (row["scheduled_date"], row["slot_id"]):
            raise ApiError(422, "same_time", "This is already the booked time. Pick another date or slot.")

        # one booking change at a time per partner, as when booking
        await conn.execute("SELECT 1 FROM partners WHERE id = %s FOR UPDATE", (row["partner_id"],))
        slots = await catalogue.service_time_slots(conn, row["service_slug"], date)
        slot = next((s for s in slots["slots"] if s["id"] == time_slot_id), None)
        if slot is None:
            raise ApiError(422, "invalid_time_slot", "Choose one of the listed time slots", field="timeSlotId")
        if slot["is_express"]:
            raise ApiError(422, "express_not_allowed", "Pick a time slot. Express can't be used to change the time.",
                           field="timeSlotId")
        if not slot["available"]:
            raise ApiError(409, "slot_unavailable", _SLOT_MESSAGES.get(slot["reason"], "This slot can't be booked"),
                           reason=slot["reason"])

        start = dt.datetime.combine(slots["date"], slot["starts_at"], ZoneInfo(row["timezone"])).astimezone(dt.UTC)
        respond_by = min(now + dt.timedelta(minutes=row["offer_timeout_minutes"]), start)
        if row["status"] == "searching":
            # not accepted yet: change at once, and give the provider a fresh answer window
            await conn.execute(
                """
                INSERT INTO booking_reschedules (booking_id, from_date, from_slot_id, to_date, to_slot_id, status,
                                                 requested_at, responded_at)
                VALUES (%s, %s, %s, %s, %s, 'applied', %s, %s)
                """,
                (row["id"], row["scheduled_date"], row["slot_id"], slots["date"], time_slot_id, now, now),
            )
            await conn.execute(
                """
                UPDATE bookings SET scheduled_date = %s, time_slot_id = %s, reschedule_count = reschedule_count + 1
                 WHERE id = %s
                """,
                (slots["date"], time_slot_id, row["id"]),
            )
            await conn.execute(
                """
                UPDATE booking_offers SET offered_at = %s, expires_at = %s
                 WHERE booking_id = %s AND status = 'offered'
                """,
                (now, respond_by, row["id"]),
            )
        else:
            # accepted: ask the provider; the booking keeps its time until they accept
            await conn.execute(
                """
                INSERT INTO booking_reschedules (booking_id, from_date, from_slot_id, to_date, to_slot_id, status,
                                                 requested_at, expires_at)
                VALUES (%s, %s, %s, %s, %s, 'pending', %s, %s)
                """,
                (row["id"], row["scheduled_date"], row["slot_id"], slots["date"], time_slot_id, now, respond_by),
            )
            await conn.execute(
                "UPDATE bookings SET reschedule_count = reschedule_count + 1 WHERE id = %s", (row["id"],)
            )
    return await get_customer_booking(conn, user_id, code)


async def answer_reschedule(
    conn: AsyncConnection, user_id: uuid.UUID, code: str, *, accept: bool, reason: str | None = None
) -> dict[str, Any]:
    """The partner accepts (the booking moves) or declines (it keeps its time) a time change."""
    partner = await partner_of(conn, user_id)
    now = _now()
    await expire_offers(conn, now)
    async with conn.transaction():
        await _set_actor(conn, "partner", user_id)
        row = await _partner_job(conn, partner["id"], code, lock=True)
        request = await (
            await conn.execute(
                """
                SELECT id, status, to_date, to_slot_id FROM booking_reschedules
                 WHERE booking_id = %s ORDER BY id DESC LIMIT 1 FOR UPDATE
                """,
                (row["id"],),
            )
        ).fetchone()
        if request is None or request["status"] != "pending":
            if request is not None and request["status"] == "expired":
                raise ApiError(409, "reschedule_expired", "The time to answer this change has passed")
            raise ApiError(409, "no_reschedule_request", "There's no time change waiting for your answer")
        if accept:
            await conn.execute(
                "UPDATE booking_reschedules SET status = 'accepted', responded_at = %s WHERE id = %s",
                (now, request["id"]),
            )
            await conn.execute(
                "UPDATE bookings SET scheduled_date = %s, time_slot_id = %s WHERE id = %s",
                (request["to_date"], request["to_slot_id"], row["id"]),
            )
        else:
            await conn.execute(
                "UPDATE booking_reschedules SET status = 'declined', responded_at = %s, reason = %s WHERE id = %s",
                (now, (reason or "").strip() or None, request["id"]),
            )
    return await get_partner_job(conn, user_id, code)


# --- review ---------------------------------------------------------------------------


async def review_booking(
    conn: AsyncConnection, user_id: uuid.UUID, code: str, *, rating: int, comment: str
) -> dict[str, Any]:
    """Add or change the customer's review of a completed booking (for 30 days)."""
    now = _now()
    async with conn.transaction():
        row = await _customer_booking(conn, user_id, code, lock=True)
        if row["status"] != "completed":
            raise ApiError(409, "cannot_review", "You can rate a booking once the job is completed",
                           status=row["status"])
        if not _review_open(row, now):
            raise ApiError(409, "review_locked", "Reviews can be added or changed up to 30 days after the job")
        await conn.execute(
            """
            INSERT INTO reviews (booking_id, customer_id, partner_id, service_id, rating, comment, created_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (booking_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment
            """,
            (row["id"], user_id, row["partner_id"], row["service_id"], rating, comment.strip() or None, now),
        )
    return await get_customer_booking(conn, user_id, code)


# --- other providers ------------------------------------------------------------------


async def booking_alternatives(conn: AsyncConnection, user_id: uuid.UUID, code: str) -> dict[str, Any]:
    """After the provider declined or did not answer: up to 5 other providers of the
    same kind of service who serve the address's area and are free in the same date and slot."""
    await expire_offers(conn)
    row = await _customer_booking(conn, user_id, code)
    if row["status"] != "cancelled" or row["cancel_code"] not in ("declined", "no_response"):
        raise ApiError(409, "no_alternatives", "Other providers are suggested when a provider can't take a booking")
    result = {
        "date": row["scheduled_date"],
        "time_slot": {"id": row["slot_id"], "label": row["slot_label"]},
        "slot_open": await catalogue.slot_open(conn, row["timezone"], row["scheduled_date"], row["slot_id"]),
        "items": [],
    }
    if not result["slot_open"] or row["locality_id"] is None:
        return result
    candidates = await catalogue.similar_services(
        conn, category_id=row["category_id"], city_id=row["city_id"], locality_id=row["locality_id"],
        exclude_partner=row["partner_id"], exclude_owner=user_id,
    )
    for service in candidates:
        slots = await catalogue.service_time_slots(conn, service["id"], row["scheduled_date"])
        if any(s["id"] == row["slot_id"] and s["available"] for s in slots["slots"]):
            result["items"].append(service)
            if len(result["items"]) == MAX_ALTERNATIVES:
                break
    return result
