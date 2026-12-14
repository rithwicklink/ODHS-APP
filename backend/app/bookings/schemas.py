"""Request and response bodies for bookings (customer) and jobs (partner). camelCase JSON."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Literal

from pydantic import Field

from app.auth.schemas import CamelModel
from app.catalogue.schemas import ServiceOut

BookingStatus = Literal["searching", "accepted", "in_progress", "completed", "cancelled"]
CancelCode = Literal["declined", "no_response", "customer", "partner", "admin"]
RescheduleStatus = Literal["applied", "pending", "accepted", "declined", "expired", "withdrawn"]


class BookingCreate(CamelModel):
    service_id: str = Field(min_length=1, max_length=100)     # the service slug
    date: dt.date
    time_slot_id: int
    address_id: uuid.UUID                                      # one of the customer's saved addresses
    notes: str = Field(default="", max_length=500)
    payment_method: Literal["pay_now", "pay_after"] = "pay_after"


class CancelRequest(CamelModel):
    reason: str | None = Field(default=None, max_length=300)


class AcceptRequest(CamelModel):
    member_id: uuid.UUID | None = None   # agencies: the team member who will go


class DeclineRequest(CamelModel):
    reason: str | None = Field(default=None, max_length=300)


class RescheduleRequest(CamelModel):
    date: dt.date
    time_slot_id: int


class RescheduleAnswer(CamelModel):
    reason: str | None = Field(default=None, max_length=300)   # when declining


class ReviewRequest(CamelModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class StartRequest(CamelModel):
    code: str = Field(pattern=r"^\d{4}$")   # the customer's 4-digit start code


class BookedService(CamelModel):
    id: str
    name: str
    category: str
    category_code: str


class BookedSlot(CamelModel):
    id: int
    label: str
    is_express: bool
    starts_at: dt.time | None
    ends_at: dt.time | None


class Price(CamelModel):
    amount: float          # service price
    visiting_fee: float
    platform_fee: float
    total: float           # what the customer pays


class BookingEvent(CamelModel):
    status: BookingStatus
    actor: Literal["customer", "partner", "admin", "system"]
    at: dt.datetime
    note: str | None


class Reschedule(CamelModel):
    # applied: changed at once (not yet accepted); pending: waiting for the provider;
    # accepted / declined / expired (no answer): the provider's answer; withdrawn: booking cancelled or started
    status: RescheduleStatus
    from_date: dt.date
    from_slot: str                 # slot label
    to_date: dt.date
    to_slot: str
    to_slot_id: int
    requested_at: dt.datetime
    respond_by: dt.datetime | None     # pending only
    responded_at: dt.datetime | None
    reason: str | None                 # the provider's reason when declining


class _BookingBase(CamelModel):
    code: str                          # e.g. 'KC-1001'
    status: BookingStatus              # searching = waiting for the provider to accept
    cancel_code: CancelCode | None
    cancel_reason: str | None
    late_cancellation: bool            # cancelled by the customer inside the free-cancellation window
    service: BookedService
    scheduled_date: dt.date
    time_slot: BookedSlot
    notes: str
    price: Price
    payment_method: Literal["pay_now", "pay_after", "cod"]
    # pending = unpaid (Pay now, no gateway yet); pay_after_service; collected; paid; refunded; failed
    payment_status: str
    assigned_member: str | None
    respond_by: dt.datetime | None     # while searching: the provider must accept before this
    created_at: dt.datetime
    accepted_at: dt.datetime | None
    started_at: dt.datetime | None
    completed_at: dt.datetime | None
    cancelled_at: dt.datetime | None
    reschedules: list[Reschedule]          # oldest first
    pending_reschedule: Reschedule | None  # a time change waiting for the provider


class BookingProvider(CamelModel):
    name: str
    type: Literal["Agency", "Individual"]
    phone: str | None                  # shown while the booking is accepted or in progress
    member_phone: str | None           # the assigned team member's phone, same rule


class BookingAddress(CamelModel):
    id: uuid.UUID | None               # the saved address (None if it was deleted since)
    location_type: Literal["home", "office", "other"]
    text: str
    locality: str | None


class MyReview(CamelModel):
    rating: int
    comment: str | None
    created_at: dt.datetime
    updated_at: dt.datetime
    editable_until: dt.datetime


class BookingOut(_BookingBase):
    provider: BookingProvider
    address: BookingAddress
    contact_phone: str
    start_otp: str | None              # read out to the professional to start; hidden once finished
    can_cancel: bool
    free_cancellation_until: dt.datetime | None
    can_reschedule: bool
    reschedules_left: int
    review: MyReview | None
    can_review: bool                   # completed, and within 30 days of completion (add or edit)


class BookingDetail(BookingOut):
    events: list[BookingEvent]


class BookingPage(CamelModel):
    items: list[BookingOut]
    total: int
    limit: int
    offset: int


class JobCustomer(CamelModel):
    name: str                  # first name only until the job is accepted
    phone: str | None          # shown once accepted
    address: str | None        # shown once accepted
    location_type: Literal["home", "office", "other"]
    locality: str | None


class JobOut(_BookingBase):
    customer: JobCustomer
    partner_earning: float     # service price minus commission
    start_code_attempts_left: int


class JobDetail(JobOut):
    events: list[BookingEvent]


class JobPage(CamelModel):
    items: list[JobOut]
    total: int
    limit: int
    offset: int


class AlternativeSlot(CamelModel):
    id: int
    label: str


class Alternatives(CamelModel):
    date: dt.date
    time_slot: AlternativeSlot
    slot_open: bool                # False when the date and slot have already passed
    items: list[ServiceOut]        # up to 5, free in that date and slot, best rated first
