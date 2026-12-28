"""Gross platform collections, measured at the time funds were received."""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import Date, and_, cast, func, select, true
from sqlalchemy.orm import Session

from app.booking.availability import VENUE_TIME_ZONE
from app.booking.models import Booking, PaymentAttempt
from app.core.problems import ApiProblem
from app.venue.models import Court, Venue


class RevenueVenue(BaseModel):
    id: UUID
    name: str


class DailyRevenue(BaseModel):
    day: date
    amountVnd: str


class RevenueItem(BaseModel):
    bookingCode: str
    venueName: str
    courtName: str
    reference: str
    paidAt: datetime
    amountVnd: str


class RevenuePage(BaseModel):
    totalVnd: str
    todayVnd: str
    monthVnd: str
    daily: list[DailyRevenue]
    venues: list[RevenueVenue]
    items: list[RevenueItem]
    page: int
    size: int
    totalElements: int


def platform_revenue(
    db: Session,
    *,
    now: datetime,
    venue_id: UUID | None,
    start: date | None,
    end: date | None,
    page: int,
    size: int,
) -> RevenuePage:
    if start and end and start > end:
        raise ApiProblem(
            422, "VALIDATION_ERROR", "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc."
        )
    today = now.astimezone(VENUE_TIME_ZONE).date()
    # Count one settled payment per booking, never raw webhook deliveries or owner receipts.
    payments = (
        select(
            PaymentAttempt.booking_id,
            PaymentAttempt.paid_at,
            cast(func.timezone(VENUE_TIME_ZONE.key, PaymentAttempt.paid_at), Date).label("day"),
            PaymentAttempt.amount_vnd,
            PaymentAttempt.reference,
            Booking.booking_code,
            Venue.name.label("venue_name"),
            Court.name.label("court_name"),
        )
        .join(Booking, Booking.id == PaymentAttempt.booking_id)
        .join(Court, Court.id == Booking.court_id)
        .join(Venue, Venue.id == Court.venue_id)
        .where(
            PaymentAttempt.status == "PAID",
            PaymentAttempt.paid_at.is_not(None),
            PaymentAttempt.recipient_owner_id.is_(None),
            Booking.status.in_(("CONFIRMED", "CANCELLED")),
        )
        .distinct(PaymentAttempt.booking_id)
        .order_by(PaymentAttempt.booking_id, PaymentAttempt.paid_at, PaymentAttempt.id)
    )
    if venue_id:
        payments = payments.where(Venue.id == venue_id)
    receipts = payments.subquery()
    fields = receipts.c
    period = and_(
        fields.day >= start if start else true(),
        fields.day <= end if end else true(),
    )
    # Current day/month cards follow the venue filter independently of the history range.
    totals = db.execute(
        select(
            func.count().filter(period),
            func.sum(fields.amount_vnd).filter(period),
            func.sum(fields.amount_vnd).filter(fields.day == today),
            func.sum(fields.amount_vnd).filter(fields.day.between(today.replace(day=1), today)),
        ).select_from(receipts)
    ).one()
    rows = db.execute(
        select(receipts)
        .where(period)
        .order_by(fields.paid_at.desc(), fields.booking_id.desc())
        .offset(page * size)
        .limit(size)
    )
    daily = db.execute(
        select(fields.day, func.sum(fields.amount_vnd))
        .where(period)
        .group_by(fields.day)
        .order_by(fields.day)
    )
    venues = db.execute(select(Venue.id, Venue.name).order_by(Venue.name, Venue.id))
    return RevenuePage(
        totalVnd=str(totals[1] or 0),
        todayVnd=str(totals[2] or 0),
        monthVnd=str(totals[3] or 0),
        daily=[DailyRevenue(day=day, amountVnd=str(amount)) for day, amount in daily],
        venues=[RevenueVenue(id=uid, name=name) for uid, name in venues],
        items=[
            RevenueItem(
                bookingCode=row.booking_code,
                venueName=row.venue_name,
                courtName=row.court_name,
                paidAt=row.paid_at,
                reference=row.reference,
                amountVnd=str(row.amount_vnd),
            )
            for row in rows
        ],
        page=page,
        size=size,
        totalElements=totals[0],
    )
