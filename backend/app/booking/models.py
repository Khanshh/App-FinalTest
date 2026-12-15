from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_bookings_user_key"),
        CheckConstraint("status IN ('HELD', 'CONFIRMED', 'EXPIRED')", name="ck_bookings_status"),
        CheckConstraint("player_count > 0 AND total_vnd > 0", name="ck_bookings_values"),
        Index("ix_bookings_status_expires", "status", "hold_expires_at"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    booking_code: Mapped[str] = mapped_column(String(24), unique=True)
    idempotency_key: Mapped[str] = mapped_column(String(128))
    request_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(12))
    player_count: Mapped[int] = mapped_column(Integer)
    total_vnd: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    hold_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BookingSlot(Base):
    __tablename__ = "booking_slots"
    __table_args__ = (
        CheckConstraint(
            "starts_at < ends_at AND hourly_price_vnd > 0", name="ck_booking_slots_values"
        ),
        ExcludeConstraint(
            ("court_id", "="),
            (text("tstzrange(starts_at, ends_at, '[)')"), "&&"),
            where=text("released_at IS NULL"),
            name="ex_booking_slots_overlap",
        ),
        Index("ix_booking_slots_court", "court_id"),
    )

    booking_id: Mapped[UUID] = mapped_column(ForeignKey("bookings.id"), primary_key=True)
    court_id: Mapped[UUID] = mapped_column(ForeignKey("courts.id", ondelete="RESTRICT"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    hourly_price_vnd: Mapped[int] = mapped_column(BigInteger)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PaymentAttempt(Base):
    __tablename__ = "payment_attempts"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'PAID', 'EXPIRED')", name="ck_payment_attempts_status"
        ),
        CheckConstraint("amount_vnd > 0", name="ck_payment_attempts_amount"),
        Index("ix_payment_attempts_booking", "booking_id"),
        Index(
            "uq_payment_attempts_pending_booking",
            "booking_id",
            unique=True,
            postgresql_where=text("status = 'PENDING'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True)
    booking_id: Mapped[UUID] = mapped_column(ForeignKey("bookings.id"))
    reference: Mapped[str] = mapped_column(String(24), unique=True)
    account_number: Mapped[str] = mapped_column(String(32))
    recipient_name: Mapped[str] = mapped_column(String(100))
    amount_vnd: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(12))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PaymentEvent(Base):
    __tablename__ = "payment_events"
    __table_args__ = (CheckConstraint("amount_vnd > 0", name="ck_payment_events_amount"),)

    sepay_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    payment_attempt_id: Mapped[UUID | None] = mapped_column(ForeignKey("payment_attempts.id"))
    payment_reference: Mapped[str | None] = mapped_column(String(24))
    bank_reference: Mapped[str] = mapped_column(String(128))
    amount_vnd: Mapped[int] = mapped_column(BigInteger)
    transferred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    result: Mapped[str] = mapped_column(String(32))
