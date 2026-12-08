"""Profile, phone verification and saved addresses of the signed-in user.

Tables used: users, otp_codes (purpose 'verify_phone'), addresses, localities, cities.
"""

from __future__ import annotations

import uuid
from typing import Any

from psycopg import AsyncConnection, sql
from psycopg.errors import UniqueViolation

from app.auth import service as auth_service
from app.auth.sms import SmsSender
from app.config import Settings
from app.errors import ApiError
from app.me.schemas import AddressCreate, AddressUpdate, ProfileUpdate

MAX_ADDRESSES = 20

_PHONE_IN_USE = ApiError(
    409,
    "phone_in_use",
    "This number is already linked to another Need account. Sign in with your mobile number instead.",
)


def _required(field: str) -> ApiError:
    return ApiError(422, "validation_error", "Invalid request", details=[{"field": field, "message": "Cannot be empty"}])


# --- profile ------------------------------------------------------------------


async def update_profile(conn: AsyncConnection, user_id: uuid.UUID, body: ProfileUpdate) -> dict[str, Any]:
    changes = body.model_dump(include=body.model_fields_set)
    for field, name in (("full_name", "fullName"), ("phone", "phone")):
        if field in changes and changes[field] is None:
            raise _required(name)

    try:
        async with conn.transaction():
            if "phone" in changes:
                current = await (
                    await conn.execute("SELECT phone::text AS phone FROM users WHERE id = %s FOR UPDATE", (user_id,))
                ).fetchone()
                if current["phone"] == changes["phone"]:
                    del changes["phone"]  # same number: keep it (and whether it is verified)
                else:
                    owner = await _phone_owner(conn, changes["phone"])
                    if owner is not None and owner != user_id:
                        raise _PHONE_IN_USE
                    changes["phone_verified_at"] = None  # a new number starts unverified
            if changes:
                assignments = sql.SQL(", ").join(
                    sql.SQL("{} = {}").format(sql.Identifier(column), sql.Placeholder(column)) for column in changes
                )
                await conn.execute(
                    sql.SQL("UPDATE users SET {} WHERE id = {}").format(assignments, sql.Placeholder("user_id")),
                    {**changes, "user_id": user_id},
                )
    except UniqueViolation:
        # another account took this number between the check and the update
        raise _PHONE_IN_USE from None
    return await auth_service.load_user(conn, user_id)


# --- phone --------------------------------------------------------------------


async def _phone_owner(conn: AsyncConnection, phone: str, *, verified_only: bool = False) -> uuid.UUID | None:
    query = "SELECT id FROM users WHERE phone = %s"
    if verified_only:
        query += " AND phone_verified_at IS NOT NULL"
    row = await (await conn.execute(query, (phone,))).fetchone()
    return row["id"] if row else None


async def send_phone_code(
    conn: AsyncConnection, settings: Settings, sms: SmsSender, *, user_id: uuid.UUID, phone: str, ip: str | None
) -> None:
    # A number another account only typed in (unverified) can still be proved here.
    owner = await _phone_owner(conn, phone, verified_only=True)
    if owner is not None and owner != user_id:
        raise _PHONE_IN_USE
    await auth_service.send_otp(conn, settings, sms, phone=phone, purpose="verify_phone", ip=ip)


async def verify_phone(
    conn: AsyncConnection, settings: Settings, *, user_id: uuid.UUID, phone: str, code: str
) -> dict[str, Any]:
    failure: ApiError | None = None
    try:
        async with conn.transaction():
            owner = await _phone_owner(conn, phone, verified_only=True)
            if owner is not None and owner != user_id:
                failure = _PHONE_IN_USE
            else:
                failure = await auth_service.consume_otp(
                    conn, settings, phone=phone, purpose="verify_phone", code=code
                )
            if failure is None:
                unverified_holder = await _phone_owner(conn, phone)
                if unverified_holder is not None and unverified_holder != user_id:
                    await auth_service.release_unverified_phone(conn, unverified_holder)
                await conn.execute(
                    "UPDATE users SET phone = %s, phone_verified_at = now() WHERE id = %s", (phone, user_id)
                )
    except UniqueViolation:
        # another account took this number between the check and the update
        raise _PHONE_IN_USE from None
    # Raised after the transaction so a wrong attempt is counted
    if failure:
        raise failure
    return await auth_service.load_user(conn, user_id)


# --- addresses ----------------------------------------------------------------

_ADDRESS_SELECT = """
    SELECT a.id, a.location_type::text AS location_type, a.label, a.line1, a.line2, a.landmark,
           a.locality_id, l.name AS locality_name, c.slug AS city_slug, c.name AS city_name,
           a.pincode, a.is_default
      FROM addresses a
      JOIN cities c ON c.id = a.city_id
      LEFT JOIN localities l ON l.id = a.locality_id
"""


async def list_addresses(conn: AsyncConnection, user_id: uuid.UUID) -> list[dict[str, Any]]:
    cursor = await conn.execute(
        _ADDRESS_SELECT + " WHERE a.user_id = %s ORDER BY a.is_default DESC, a.created_at DESC", (user_id,)
    )
    return await cursor.fetchall()


async def _get_address(conn: AsyncConnection, user_id: uuid.UUID, address_id: uuid.UUID) -> dict[str, Any]:
    row = await (
        await conn.execute(_ADDRESS_SELECT + " WHERE a.id = %s AND a.user_id = %s", (address_id, user_id))
    ).fetchone()
    if row is None:
        raise ApiError(404, "address_not_found", "Address not found")
    return row


async def _lock_user(conn: AsyncConnection, user_id: uuid.UUID) -> None:
    """Serialise address changes per user, so the one-default rule never races."""
    await conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))


async def _city_of_locality(conn: AsyncConnection, locality_id: int) -> int:
    row = await (
        await conn.execute(
            """
            SELECT l.city_id FROM localities l JOIN cities c ON c.id = l.city_id
             WHERE l.id = %s AND l.is_active AND c.is_live
            """,
            (locality_id,),
        )
    ).fetchone()
    if row is None:
        raise ApiError(422, "locality_not_found", "Choose a locality from the list")
    return row["city_id"]


async def _clear_default(conn: AsyncConnection, user_id: uuid.UUID) -> None:
    await conn.execute("UPDATE addresses SET is_default = false WHERE user_id = %s AND is_default", (user_id,))


async def create_address(conn: AsyncConnection, user_id: uuid.UUID, body: AddressCreate) -> dict[str, Any]:
    async with conn.transaction():
        await _lock_user(conn, user_id)
        count = (
            await (await conn.execute("SELECT count(*) AS n FROM addresses WHERE user_id = %s", (user_id,))).fetchone()
        )["n"]
        if count >= MAX_ADDRESSES:
            raise ApiError(409, "too_many_addresses", f"You can save up to {MAX_ADDRESSES} addresses")
        city_id = await _city_of_locality(conn, body.locality_id)
        is_default = body.is_default or count == 0  # the first address is the default
        if is_default:
            await _clear_default(conn, user_id)
        row = await (
            await conn.execute(
                """
                INSERT INTO addresses
                       (user_id, location_type, label, line1, line2, landmark, city_id, locality_id, pincode, is_default)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (user_id, body.location_type, body.label, body.line1, body.line2, body.landmark,
                 city_id, body.locality_id, body.pincode, is_default),
            )
        ).fetchone()
    return await _get_address(conn, user_id, row["id"])


async def update_address(
    conn: AsyncConnection, user_id: uuid.UUID, address_id: uuid.UUID, body: AddressUpdate
) -> dict[str, Any]:
    changes = body.model_dump(include=body.model_fields_set)
    for field, name in (("line1", "line1"), ("locality_id", "localityId"), ("location_type", "locationType")):
        if field in changes and changes[field] is None:
            raise _required(name)
    make_default = changes.pop("is_default", None) is True

    async with conn.transaction():
        await _lock_user(conn, user_id)
        await _get_address(conn, user_id, address_id)  # 404 if not this user's
        if "locality_id" in changes:
            changes["city_id"] = await _city_of_locality(conn, changes["locality_id"])
        if make_default:
            await _clear_default(conn, user_id)
            changes["is_default"] = True
        if changes:
            assignments = sql.SQL(", ").join(
                sql.SQL("{} = {}").format(sql.Identifier(column), sql.Placeholder(column)) for column in changes
            )
            await conn.execute(
                sql.SQL("UPDATE addresses SET {} WHERE id = {}").format(assignments, sql.Placeholder("address_id")),
                {**changes, "address_id": address_id},
            )
    return await _get_address(conn, user_id, address_id)


async def delete_address(conn: AsyncConnection, user_id: uuid.UUID, address_id: uuid.UUID) -> None:
    async with conn.transaction():
        await _lock_user(conn, user_id)
        await _get_address(conn, user_id, address_id)  # 404 if not this user's
        count = (
            await (await conn.execute("SELECT count(*) AS n FROM addresses WHERE user_id = %s", (user_id,))).fetchone()
        )["n"]
        if count == 1:
            raise ApiError(409, "last_address", "Add another address before deleting this one")
        deleted = await (
            await conn.execute(
                "DELETE FROM addresses WHERE id = %s AND user_id = %s RETURNING is_default", (address_id, user_id)
            )
        ).fetchone()
        if deleted is None:
            raise ApiError(404, "address_not_found", "Address not found")
        if deleted["is_default"]:
            # the newest remaining address becomes the default
            await conn.execute(
                """
                UPDATE addresses SET is_default = true
                 WHERE id = (SELECT id FROM addresses WHERE user_id = %s ORDER BY created_at DESC LIMIT 1)
                """,
                (user_id,),
            )


# --- cities -------------------------------------------------------------------


async def list_localities(conn: AsyncConnection, city_slug: str) -> list[dict[str, Any]]:
    city = await (
        await conn.execute("SELECT id FROM cities WHERE slug = %s AND is_live", (city_slug,))
    ).fetchone()
    if city is None:
        raise ApiError(404, "city_not_found", "We are not in this city yet")
    cursor = await conn.execute(
        "SELECT id, name, pincode FROM localities WHERE city_id = %s AND is_active ORDER BY name", (city["id"],)
    )
    return await cursor.fetchall()
