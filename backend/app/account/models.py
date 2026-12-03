from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class UserProfile(Base):
    __tablename__ = "user_profiles"
    __table_args__ = (
        CheckConstraint(
            "gender IS NULL OR gender IN ('MALE', 'FEMALE', 'OTHER')",
            name="ck_user_profiles_gender",
        ),
    )

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        primary_key=True,
    )
    avatar_url: Mapped[str | None] = mapped_column(String(500))
    date_of_birth: Mapped[str | None] = mapped_column(String(10))
    area: Mapped[str | None] = mapped_column(String(150))
    gender: Mapped[str | None] = mapped_column(String(16))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )


class OwnerPaymentQr(Base):
    __tablename__ = "owner_payment_qrs"
    __table_args__ = (
        CheckConstraint("length(btrim(bank_name)) > 0", name="ck_owner_qr_bank_name"),
        CheckConstraint("length(btrim(account_number)) > 0", name="ck_owner_qr_account_number"),
        CheckConstraint("length(btrim(account_holder)) > 0", name="ck_owner_qr_account_holder"),
        Index("ix_owner_payment_qrs_owner_id", "owner_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    bank_name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_number: Mapped[str] = mapped_column(String(50), nullable=False)
    account_holder: Mapped[str] = mapped_column(String(120), nullable=False)
    qr_image_url: Mapped[str | None] = mapped_column(Text)
    is_default: Mapped[bool] = mapped_column(
        Boolean, server_default=text("true"), default=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )


class OwnerPromotion(Base):
    __tablename__ = "owner_promotions"
    __table_args__ = (
        CheckConstraint("length(btrim(title)) > 0", name="ck_owner_promotions_title"),
        CheckConstraint(
            "discount_type IN ('PERCENT', 'FIXED')",
            name="ck_owner_promotions_discount_type",
        ),
        CheckConstraint("discount_value > 0", name="ck_owner_promotions_discount_value"),
        CheckConstraint(
            "discount_type <> 'PERCENT' OR discount_value <= 100",
            name="ck_owner_promotions_percent_max",
        ),
        CheckConstraint("min_order_vnd >= 0", name="ck_owner_promotions_min_order"),
        CheckConstraint("total_quantity > 0", name="ck_owner_promotions_total_quantity"),
        CheckConstraint("used_count >= 0", name="ck_owner_promotions_used_count"),
        CheckConstraint("per_customer_limit > 0", name="ck_owner_promotions_customer_limit"),
        CheckConstraint(
            "status IN ('ACTIVE', 'UPCOMING', 'ENDED', 'DRAFT')",
            name="ck_owner_promotions_status",
        ),
        Index("ix_owner_promotions_owner_status", "owner_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    discount_type: Mapped[str] = mapped_column(String(16), nullable=False)
    discount_value: Mapped[int] = mapped_column(BigInteger, nullable=False)
    min_order_vnd: Mapped[int] = mapped_column(
        BigInteger, server_default=text("0"), default=0, nullable=False
    )
    venue_name: Mapped[str] = mapped_column(String(150), nullable=False)
    court_scope: Mapped[str] = mapped_column(String(150), nullable=False)
    time_window: Mapped[str] = mapped_column(String(50), nullable=False)
    total_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    used_count: Mapped[int] = mapped_column(
        Integer, server_default=text("0"), default=0, nullable=False
    )
    per_customer_limit: Mapped[int] = mapped_column(
        Integer, server_default=text("1"), default=1, nullable=False
    )
    start_date: Mapped[str] = mapped_column(String(10), nullable=False)
    end_date: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), server_default=text("'ACTIVE'"), default="ACTIVE", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )


class SupportTicket(Base):
    __tablename__ = "support_tickets"
    __table_args__ = (
        CheckConstraint("length(btrim(subject)) > 0", name="ck_support_tickets_subject"),
        CheckConstraint("length(btrim(message)) > 0", name="ck_support_tickets_message"),
        CheckConstraint(
            "category IN ('BOOKING', 'COURT_ISSUE', 'PAYMENT', 'OTHER')",
            name="ck_support_tickets_category",
        ),
        CheckConstraint(
            "status IN ('RECEIVED', 'IN_PROGRESS', 'RESOLVED')",
            name="ck_support_tickets_status",
        ),
        Index("ix_support_tickets_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT")
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    subject: Mapped[str] = mapped_column(String(150), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(
        String(16), server_default=text("'RECEIVED'"), default="RECEIVED", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
