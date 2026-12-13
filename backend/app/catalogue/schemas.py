"""Response bodies for the public catalogue (camelCase JSON, same field names as the web app's ServiceItem)."""

from __future__ import annotations

import datetime as dt
from typing import Literal

from app.auth.schemas import CamelModel


class CategoryOut(CamelModel):
    code: str                 # e.g. 'ac_repair' (use it as ?category=)
    name: str                 # e.g. 'AC Repair'
    requires_license: bool
    service_count: int        # services listed in the city asked for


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
    available_today: bool
    tag: str | None
    description: str
    inclusions: list[str]


class ServicePage(CamelModel):
    items: list[ServiceOut]
    total: int                # all matches, for paging
    limit: int
    offset: int


class ProviderOut(CamelModel):
    name: str
    type: Literal["Agency", "Individual"]
    locality: str
    rating: float
    rating_count: int
    experience_years: int | None   # individuals
    staff_count: int | None        # agencies
    joined_at: dt.datetime


class ServiceDetail(ServiceOut):
    city: str
    city_slug: str
    provider: ProviderOut


class TimeSlotOut(CamelModel):
    id: int
    label: str                # e.g. '09:00 AM - 11:00 AM', 'Express (Within 60 mins)'
    is_express: bool
    starts_at: dt.time | None
    ends_at: dt.time | None
    available: bool           # can still be booked for the date asked for


class TimeSlotsOut(CamelModel):
    date: dt.date
    slots: list[TimeSlotOut]
