from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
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
        UniqueConstraint("id", "customer_id", name="uq_bookings_id_customer"),
        CheckConstraint("end_at > start_at", name="ck_bookings_period"),
        CheckConstraint("length(btrim(booking_code)) > 0", name="ck_bookings_code"),
        CheckConstraint(
            "status IN ('PENDING_PAYMENT','HELD','CONFIRMED','CANCELLED','EXPIRED')",
            name="ck_bookings_status",
        ),
        CheckConstraint(
            "(status = 'CANCELLED') = (cancelled_at IS NOT NULL)", name="ck_bookings_cancelled_at"
        ),
        Index("ix_bookings_customer_start", "customer_id", "start_at", "id"),
        UniqueConstraint("customer_id", "idempotency_key", name="uq_bookings_customer_key"),
        CheckConstraint(
            """
            (idempotency_key IS NULL AND request_hash IS NULL AND player_count IS NULL
                AND total_vnd IS NULL AND hold_expires_at IS NULL AND confirmed_at IS NULL
                AND status NOT IN ('HELD', 'EXPIRED'))
            OR (idempotency_key IS NOT NULL AND request_hash IS NOT NULL
                AND player_count IS NOT NULL AND player_count > 0
                AND total_vnd IS NOT NULL AND total_vnd > 0 AND hold_expires_at IS NOT NULL)
            """,
            name="ck_bookings_checkout_values",
        ),
        Index("ix_bookings_status_expires", "status", "hold_expires_at"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    booking_code: Mapped[str] = mapped_column(String(32), unique=True)
    customer_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    court_id: Mapped[UUID] = mapped_column(ForeignKey("courts.id"))
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(24))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    idempotency_key: Mapped[str | None] = mapped_column(String(128))
    request_hash: Mapped[str | None] = mapped_column(String(64))
    player_count: Mapped[int | None]
    total_vnd: Mapped[int | None] = mapped_column(BigInteger)
    hold_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()")
    )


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
    bank_code: Mapped[str] = mapped_column(String(12))
    recipient_name: Mapped[str] = mapped_column(String(120))
    # A null owner identifies platform payments, including historical MB transfers.
    recipient_owner_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    reported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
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
