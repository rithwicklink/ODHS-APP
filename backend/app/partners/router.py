"""/v1/partner/me: the signed-in partner's business, team and services."""

from __future__ import annotations

from fastapi import APIRouter

from app.deps import CallerDep, Conn
from app.partners import service
from app.partners.schemas import PartnerMe

router = APIRouter(prefix="/partner", tags=["partner"])


@router.get(
    "/me",
    response_model=PartnerMe,
    summary="My partner business",
    description="Works for every verification status, so the app can show 'under review'. "
    "404 `not_a_partner` when this account has no partner business.",
)
async def partner_me(caller: CallerDep, conn: Conn):
    return await service.get_partner_me(conn, caller.user_id)
