"""Bookings for customers (/v1/bookings) and jobs for partners (/v1/partner/jobs). Sign-in required."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, status

from app.bookings import service
from app.bookings.schemas import (
    AcceptRequest,
    BookingCreate,
    BookingDetail,
    BookingPage,
    CancelRequest,
    DeclineRequest,
    JobDetail,
    JobPage,
    RescheduleAnswer,
    RescheduleRequest,
    ReviewRequest,
    StartRequest,
    Alternatives,
)
from app.deps import CallerDep, Conn

router = APIRouter(prefix="/bookings", tags=["bookings"])
partner_router = APIRouter(prefix="/partner/jobs", tags=["partner jobs"])

Limit = Annotated[int, Query(ge=1, le=50)]
Offset = Annotated[int, Query(ge=0)]


@router.post("", status_code=status.HTTP_201_CREATED, response_model=BookingDetail,
             summary="Book a service (sent to the provider to accept)")
async def create_booking(caller: CallerDep, conn: Conn, body: BookingCreate):
    return await service.create_booking(
        conn, caller.user_id, service_slug=body.service_id, date=body.date, time_slot_id=body.time_slot_id,
        address_id=body.address_id, notes=body.notes, payment_method=body.payment_method,
    )


@router.get("", response_model=BookingPage, summary="My bookings: upcoming or past")
async def list_bookings(caller: CallerDep, conn: Conn, view: service.CustomerView = "upcoming",
                        limit: Limit = 20, offset: Offset = 0):
    return await service.list_customer_bookings(conn, caller.user_id, view=view, limit=limit, offset=offset)


@router.get("/{code}", response_model=BookingDetail, summary="One of my bookings, with its status history")
async def get_booking(caller: CallerDep, conn: Conn, code: str):
    return await service.get_customer_booking(conn, caller.user_id, code)


@router.post("/{code}/cancel", response_model=BookingDetail, summary="Cancel before the job starts")
async def cancel_booking(caller: CallerDep, conn: Conn, code: str, body: CancelRequest | None = None):
    return await service.cancel_booking(conn, caller.user_id, code, body.reason if body else None)


@router.post("/{code}/reschedule", response_model=BookingDetail,
             summary="Change the date and slot (a request to the provider once accepted)")
async def reschedule_booking(caller: CallerDep, conn: Conn, code: str, body: RescheduleRequest):
    return await service.reschedule_booking(conn, caller.user_id, code, date=body.date,
                                            time_slot_id=body.time_slot_id)


@router.post("/{code}/review", response_model=BookingDetail,
             summary="Rate a completed booking (add or change, for 30 days)")
async def review_booking(caller: CallerDep, conn: Conn, code: str, body: ReviewRequest):
    return await service.review_booking(conn, caller.user_id, code, rating=body.rating, comment=body.comment)


@router.get("/{code}/alternatives", response_model=Alternatives,
            summary="Other providers free at the same time, after a decline or no answer")
async def booking_alternatives(caller: CallerDep, conn: Conn, code: str):
    return await service.booking_alternatives(conn, caller.user_id, code)


@partner_router.get("", response_model=JobPage, summary="Jobs: new (to accept), upcoming, completed, cancelled")
async def list_jobs(caller: CallerDep, conn: Conn, tab: service.PartnerTab = "new",
                    limit: Limit = 20, offset: Offset = 0):
    return await service.list_partner_jobs(conn, caller.user_id, tab=tab, limit=limit, offset=offset)


@partner_router.get("/{code}", response_model=JobDetail, summary="One job (address and phone once accepted)")
async def get_job(caller: CallerDep, conn: Conn, code: str):
    return await service.get_partner_job(conn, caller.user_id, code)


@partner_router.post("/{code}/accept", response_model=JobDetail, summary="Accept a new booking")
async def accept_job(caller: CallerDep, conn: Conn, code: str, body: AcceptRequest | None = None):
    return await service.accept_job(conn, caller.user_id, code, body.member_id if body else None)


@partner_router.post("/{code}/decline", response_model=JobDetail, summary="Decline a new booking")
async def decline_job(caller: CallerDep, conn: Conn, code: str, body: DeclineRequest | None = None):
    return await service.decline_job(conn, caller.user_id, code, body.reason if body else None)


@partner_router.post("/{code}/start", response_model=JobDetail, summary="Start the job with the customer's code")
async def start_job(caller: CallerDep, conn: Conn, code: str, body: StartRequest):
    return await service.start_job(conn, caller.user_id, code, body.code)


@partner_router.post("/{code}/complete", response_model=JobDetail, summary="Mark the job completed")
async def complete_job(caller: CallerDep, conn: Conn, code: str):
    return await service.complete_job(conn, caller.user_id, code)


@partner_router.post("/{code}/reschedule/accept", response_model=JobDetail,
                     summary="Accept the customer's time change (the job moves)")
async def accept_reschedule(caller: CallerDep, conn: Conn, code: str):
    return await service.answer_reschedule(conn, caller.user_id, code, accept=True)


@partner_router.post("/{code}/reschedule/decline", response_model=JobDetail,
                     summary="Decline the customer's time change (the job keeps its time)")
async def decline_reschedule(caller: CallerDep, conn: Conn, code: str, body: RescheduleAnswer | None = None):
    return await service.answer_reschedule(conn, caller.user_id, code, accept=False,
                                           reason=body.reason if body else None)
