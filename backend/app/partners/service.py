"""The signed-in user's partner business (any verification status)."""

from __future__ import annotations

import uuid
from typing import Any

from psycopg import AsyncConnection

from app.errors import ApiError


async def get_partner_me(conn: AsyncConnection, user_id: uuid.UUID) -> dict[str, Any]:
    partner = await (
        await conn.execute(
            """
            SELECT p.id, initcap(p.provider_type::text) AS provider_type, p.business_name, p.owner_name,
                   p.phone, p.email::text AS email, p.verification_status::text AS verification_status,
                   p.rejection_reason, c.name AS city, l.name AS base_locality,
                   p.staff_count, p.experience_years, p.rating_avg AS rating, p.rating_count,
                   p.commission_rate, c.offer_timeout_minutes, p.joined_at,
                   COALESCE((SELECT array_agg(sl.name ORDER BY sl.name)
                               FROM partner_service_areas a JOIN localities sl ON sl.id = a.locality_id
                              WHERE a.partner_id = p.id), '{}') AS service_areas,
                   COALESCE((SELECT array_agg(sc.name ORDER BY sc.sort_order)
                               FROM partner_categories pc JOIN service_categories sc ON sc.id = pc.category_id
                              WHERE pc.partner_id = p.id), '{}') AS categories
              FROM partners p
              JOIN cities c     ON c.id = p.city_id
              JOIN localities l ON l.id = p.base_locality_id
             WHERE p.owner_user_id = %s
            """,
            (user_id,),
        )
    ).fetchone()
    if partner is None:
        raise ApiError(404, "not_a_partner", "No partner business is registered for this account")

    team = await (
        await conn.execute(
            """
            SELECT t.id, t.name, t.phone, sc.name AS skill, t.is_active AS active
              FROM team_members t JOIN service_categories sc ON sc.id = t.skill_id
             WHERE t.partner_id = %s
             ORDER BY t.is_active DESC, t.name
            """,
            (partner["id"],),
        )
    ).fetchall()

    services = await (
        await conn.execute(
            """
            SELECT s.slug AS id, s.name, sc.name AS category, s.price,
                   CASE WHEN s.duration_minutes %% 60 = 0 AND s.duration_minutes >= 120
                        THEN (s.duration_minutes / 60) || ' hrs'
                        ELSE s.duration_minutes || ' mins' END AS duration,
                   s.tag, s.description, s.inclusions, s.is_active AS active, s.available_today,
                   s.rating_avg AS rating, s.review_count AS reviews
              FROM services s JOIN service_categories sc ON sc.id = s.category_id
             WHERE s.partner_id = %s AND s.deleted_at IS NULL
             ORDER BY s.is_active DESC, s.created_at
            """,
            (partner["id"],),
        )
    ).fetchall()

    return {**partner, "team": team, "services": services}
