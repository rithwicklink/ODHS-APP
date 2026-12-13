"""Response bodies for /v1/partner/me (the signed-in partner's business). camelCase JSON."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Literal

from app.auth.schemas import CamelModel


class PartnerTeamMember(CamelModel):
    id: uuid.UUID
    name: str
    phone: str
    skill: str             # category name, e.g. "Cleaning"
    active: bool


class PartnerServiceOut(CamelModel):
    id: str                # slug, as in the customer catalogue
    name: str
    category: str
    price: float
    duration: str          # e.g. "90 mins", "3 hrs"
    tag: str | None
    description: str
    inclusions: list[str]
    active: bool
    available_today: bool
    rating: float
    reviews: int


class PartnerMe(CamelModel):
    id: uuid.UUID
    provider_type: Literal["Agency", "Individual"]
    business_name: str
    owner_name: str
    phone: str
    email: str | None
    # pending = under review: no jobs until verified
    verification_status: Literal["pending", "verified", "rejected"]
    rejection_reason: str | None
    city: str
    base_locality: str
    service_areas: list[str]
    categories: list[str]
    staff_count: int | None
    experience_years: int | None
    rating: float
    rating_count: int
    commission_rate: float     # e.g. 0.15
    offer_timeout_minutes: int # time allowed to accept a new booking
    joined_at: dt.datetime
    team: list[PartnerTeamMember]
    services: list[PartnerServiceOut]
