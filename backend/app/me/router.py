"""/v1/me (signed-in user's profile, phone and addresses) and /v1/cities endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Request, Response, status

from app.auth.schemas import OtpSentResponse
from app.auth.service import load_user
from app.deps import CallerDep, Conn, SettingsDep, SmsDep
from app.me import service
from app.me.schemas import (
    AddressCreate,
    AddressOut,
    AddressUpdate,
    LocalityOut,
    MeOut,
    PhoneSendRequest,
    PhoneVerifyRequest,
    ProfileUpdate,
)

router = APIRouter(prefix="/me", tags=["me"])
cities_router = APIRouter(prefix="/cities", tags=["cities"])


@router.get("", response_model=MeOut, summary="The signed-in user's profile")
async def get_me(caller: CallerDep, conn: Conn):
    return await load_user(conn, caller.user_id)


@router.patch("", response_model=MeOut, summary="Change name or gender")
async def update_me(caller: CallerDep, conn: Conn, body: ProfileUpdate):
    return await service.update_profile(conn, caller.user_id, body)


@router.post(
    "/phone/send",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=OtpSentResponse,
    summary="Send a code to add or change the mobile number",
)
async def send_phone_code(
    request: Request, caller: CallerDep, conn: Conn, settings: SettingsDep, sms: SmsDep, body: PhoneSendRequest
):
    await service.send_phone_code(
        conn, settings, sms, user_id=caller.user_id, phone=body.phone,
        ip=request.client.host if request.client else None,
    )
    return OtpSentResponse(expires_in=settings.otp_ttl_seconds, resend_after=settings.otp_resend_cooldown_seconds)


@router.post("/phone/verify", response_model=MeOut, summary="Save the mobile number with the SMS code")
async def verify_phone(caller: CallerDep, conn: Conn, settings: SettingsDep, body: PhoneVerifyRequest):
    return await service.verify_phone(conn, settings, user_id=caller.user_id, phone=body.phone, code=body.code)


@router.get("/addresses", response_model=list[AddressOut], summary="Saved addresses, default first")
async def list_addresses(caller: CallerDep, conn: Conn):
    return await service.list_addresses(conn, caller.user_id)


@router.post(
    "/addresses",
    status_code=status.HTTP_201_CREATED,
    response_model=AddressOut,
    summary="Save an address (the first one becomes the default)",
)
async def create_address(caller: CallerDep, conn: Conn, body: AddressCreate):
    return await service.create_address(conn, caller.user_id, body)


@router.patch("/addresses/{address_id}", response_model=AddressOut, summary="Edit an address")
async def update_address(caller: CallerDep, conn: Conn, address_id: uuid.UUID, body: AddressUpdate):
    return await service.update_address(conn, caller.user_id, address_id, body)


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete an address")
async def delete_address(caller: CallerDep, conn: Conn, address_id: uuid.UUID) -> Response:
    await service.delete_address(conn, caller.user_id, address_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@cities_router.get("/{slug}/localities", response_model=list[LocalityOut], summary="Localities we serve in a city")
async def list_localities(conn: Conn, slug: str):
    return await service.list_localities(conn, slug)
