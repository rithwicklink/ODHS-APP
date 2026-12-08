"""Request and response bodies for /auth. JSON uses camelCase to match the
TypeScript apps (isNewUser, accessToken, ...)."""

from __future__ import annotations

import re
import uuid
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.config import ClientApp

_INDIAN_MOBILE = re.compile(r"^[6-9]\d{9}$")


def normalize_indian_mobile(value: str) -> str:
    """Accept '98765 43210', '+91 98765-43210', '09876543210'; return 10 digits."""
    digits = re.sub(r"\D", "", value)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not _INDIAN_MOBILE.match(digits):
        raise ValueError("Enter a valid 10-digit Indian mobile number")
    return digits


IndianMobile = Annotated[str, AfterValidator(normalize_indian_mobile)]

Gender = Literal["male", "female", "other", "prefer_not_to_say"]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# --- requests -----------------------------------------------------------------


class ExchangeRequest(CamelModel):
    code: str = Field(min_length=16, max_length=128)


class OtpSendRequest(CamelModel):
    phone: IndianMobile


class OtpVerifyRequest(CamelModel):
    phone: IndianMobile
    code: str = Field(pattern=r"^\d{4,8}$")
    app: ClientApp


class RefreshRequest(CamelModel):
    # Mobile apps send it in the body; web apps rely on the httpOnly cookie.
    refresh_token: str | None = Field(default=None, max_length=128)


# --- responses ----------------------------------------------------------------


class UserOut(CamelModel):
    id: uuid.UUID
    full_name: str | None
    email: str | None
    phone: str | None
    avatar_url: str | None
    gender: Gender | None = None
    phone_verified: bool = False


class TokenPair(CamelModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    # null for web apps: their refresh token is set as an httpOnly cookie
    refresh_token: str | None


class AuthResponse(TokenPair):
    user: UserOut
    is_new_user: bool
    needs_phone: bool       # true until the user has a verified phone (needed to book)
    needs_onboarding: bool  # true until name, phone and an address are saved
    has_partner: bool       # true if the user has registered a partner business


class OtpSentResponse(CamelModel):
    expires_in: int
    resend_after: int
