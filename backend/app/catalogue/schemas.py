"""Response bodies for the public catalogue (camelCase JSON, same field names as the web app's ServiceItem)."""

from __future__ import annotations

import datetime as dt
from typing import Literal
from uuid import UUID

from app.auth.schemas import CamelModel


class CategoryOut(CamelModel):
    code: str                 # e.g. 'ac_repair' (use it as ?category=)
    name: str                 # e.g. 'AC Repair'
    requires_license: bool
    service_count: int        # services listed in the city asked for


class PolicyOut(CamelModel):
    """The city's booking rules (same for every service in the city for now)."""
    visiting_fee: float           # rupees, added to the service price
    platform_fee: float           # rupees, added to the service price
    free_cancellation_hours: int  # free cancellation until this many hours before the slot


class ServiceOut(CamelModel):
    id: str                   # the service slug, e.g. 'ac-foam-wash'
    name: str
    category: str             # category name, e.g. 'AC Repair'
    category_code: str
    provider_name: str
    provider_type: Literal["Agency", "Individual"]
    location: str             # provider's base locality
    price: float              # rupees
    duration: str             # e.g. '60 mins', '4 hrs'
    duration_minutes: int
    rating: float
    reviews: int
    available_today: bool     # takes same-day bookings and a slot today is still open
    tag: str | None
    description: str
    inclusions: list[str]
    cover_photo: str | None   # first photo, if any
    policy: PolicyOut


class ServicePage(CamelModel):
    items: list[ServiceOut]
    total: int                # all matches, for paging
    limit: int
    offset: int


class AreaOut(CamelModel):
    id: int
    name: str


class ProviderOut(CamelModel):
    name: str
    type: Literal["Agency", "Individual"]
    locality: str
    rating: float
    rating_count: int
    experience_years: int | None   # individuals
    staff_count: int | None        # agencies
    joined_at: dt.datetime
    service_area_count: int        # localities the provider takes jobs in
    service_areas: list[AreaOut]   # ... and which ones


class PhotoOut(CamelModel):
    url: str
    caption: str | None


class ServiceDetail(ServiceOut):
    city: str
    city_slug: str
    provider: ProviderOut
    photos: list[PhotoOut]
    more_from_provider: list[ServiceOut]   # up to 4 other services from the same provider


class ReviewOut(CamelModel):
    id: UUID
    rating: int               # 1-5
    comment: str | None
    author: str               # first name and last initial, e.g. 'Asha M.'
    created_at: dt.datetime


class ReviewSummary(CamelModel):
    average: float
    count: int
    breakdown: dict[str, int]  # '5' .. '1' -> number of reviews


class ReviewPage(CamelModel):
    summary: ReviewSummary
    items: list[ReviewOut]
    total: int
    limit: int
    offset: int


class TimeSlotOut(CamelModel):
    id: int
    label: str                # e.g. '09:00 AM - 11:00 AM', 'Express (Within 60 mins)'
    is_express: bool
    starts_at: dt.time | None
    ends_at: dt.time | None
    available: bool           # can still be booked for the date asked for
    # why not: 'past' (already started / day over), 'express_today_only',
    # 'no_same_day' (service takes no same-day bookings), 'full' (provider has no one free)
    reason: Literal["past", "express_today_only", "no_same_day", "full"] | None


class TimeSlotsOut(CamelModel):
    date: dt.date
    slots: list[TimeSlotOut]
