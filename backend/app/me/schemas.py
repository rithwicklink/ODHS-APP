"""Request and response bodies for /me and /cities (camelCase JSON)."""

from __future__ import annotations

import uuid
from typing import Annotated, Literal

from pydantic import BeforeValidator, Field, StringConstraints

from app.auth.schemas import CamelModel, Gender, IndianMobile, UserOut


def _blank_to_none(value: object) -> object:
    if isinstance(value, str) and not value.strip():
        return None
    return value


Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
OptionalText = Annotated[Text | None, BeforeValidator(_blank_to_none)]
Pincode = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[1-9][0-9]{5}$")]
OptionalPincode = Annotated[Pincode | None, BeforeValidator(_blank_to_none)]
LocationType = Literal["home", "office", "other"]


# --- profile ------------------------------------------------------------------


class MeOut(UserOut):
    needs_phone: bool
    needs_onboarding: bool
    has_partner: bool


class ProfileUpdate(CamelModel):
    """Only the fields sent are changed. gender: null clears it.

    phone is saved unverified (there is no SMS service yet); signing in with an
    OTP to that number, or /me/phone/verify, verifies it later."""

    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)] | None = None
    gender: Gender | None = None
    phone: IndianMobile | None = None


class PhoneSendRequest(CamelModel):
    phone: IndianMobile


class PhoneVerifyRequest(CamelModel):
    phone: IndianMobile
    code: str = Field(pattern=r"^\d{4,8}$")


# --- addresses ----------------------------------------------------------------


class AddressCreate(CamelModel):
    location_type: LocationType = "home"
    label: OptionalText = None          # e.g. "Mom's flat"
    line1: Text                         # house / flat / building
    line2: OptionalText = None          # street / area
    landmark: OptionalText = None
    locality_id: int
    pincode: OptionalPincode = None
    is_default: bool = False


class AddressUpdate(CamelModel):
    """Only the fields sent are changed. isDefault: true makes it the default."""

    location_type: LocationType | None = None
    label: OptionalText = None
    line1: Text | None = None
    line2: OptionalText = None
    landmark: OptionalText = None
    locality_id: int | None = None
    pincode: OptionalPincode = None
    is_default: Literal[True] | None = None


class AddressOut(CamelModel):
    id: uuid.UUID
    location_type: LocationType
    label: str | None
    line1: str
    line2: str | None
    landmark: str | None
    locality_id: int | None
    locality_name: str | None
    city_slug: str
    city_name: str
    pincode: str | None
    is_default: bool


# --- cities -------------------------------------------------------------------


class LocalityOut(CamelModel):
    id: int
    name: str
    pincode: str | None
