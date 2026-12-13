"""Public catalogue endpoints (no sign-in needed): /v1/categories, /v1/cities/{city}/services,
/v1/services/{slug}, /v1/services/{slug}/reviews, /v1/services/{slug}/time-slots, /v1/time-slots."""

from __future__ import annotations

import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Query

from app.catalogue import service
from app.catalogue.schemas import CategoryOut, ReviewPage, ServiceDetail, ServicePage, TimeSlotsOut
from app.config import DEFAULT_CITY as CITY_SLUG
from app.deps import Conn

router = APIRouter(tags=["catalogue"])

CityQuery = Annotated[str, Query(description="City slug", max_length=50)]


@router.get("/categories", response_model=list[CategoryOut], summary="Service categories")
async def list_categories(conn: Conn, city: CityQuery = CITY_SLUG):
    return await service.list_categories(conn, city)


@router.get("/cities/{city}/services", response_model=ServicePage, summary="Services customers can book in a city")
async def list_services(
    conn: Conn,
    city: str,
    category: Annotated[str | None, Query(description="Category code, e.g. ac_repair", max_length=50)] = None,
    q: Annotated[str | None, Query(description="Search name, provider, category, tag, locality", max_length=100)] = None,
    available_today: Annotated[bool | None, Query(alias="availableToday")] = None,
    provider_type: Annotated[service.ProviderType | None, Query(alias="providerType")] = None,
    locality: Annotated[int | None, Query(description="Locality id the provider serves")] = None,
    sort: service.Sort = "rating",
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    return await service.list_services(
        conn, city, category=category, q=q, available_today=available_today,
        provider_type=provider_type, locality_id=locality, sort=sort, limit=limit, offset=offset
    )


@router.get("/services/{slug}", response_model=ServiceDetail, summary="One service, with its provider")
async def get_service(conn: Conn, slug: str):
    return await service.get_service(conn, slug)


@router.get("/services/{slug}/reviews", response_model=ReviewPage, summary="Customer reviews of a service")
async def list_reviews(
    conn: Conn,
    slug: str,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    return await service.list_reviews(conn, slug, limit=limit, offset=offset)


@router.get("/services/{slug}/time-slots", response_model=TimeSlotsOut,
            summary="Time slots for a service on a date (closed when the provider is full)")
async def service_time_slots(
    conn: Conn,
    slug: str,
    date: Annotated[dt.date | None, Query(description="YYYY-MM-DD; default today in the city")] = None,
):
    return await service.service_time_slots(conn, slug, date)


@router.get("/time-slots", response_model=TimeSlotsOut, summary="Booking time slots for a date")
async def list_time_slots(
    conn: Conn,
    city: CityQuery = CITY_SLUG,
    date: Annotated[dt.date | None, Query(description="YYYY-MM-DD; default today in the city")] = None,
):
    return await service.list_time_slots(conn, city, date)
