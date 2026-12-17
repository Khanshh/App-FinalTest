from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Venue(Base):
    __tablename__ = "venues"
    __table_args__ = (
        CheckConstraint("length(btrim(name)) > 0", name="ck_venues_name"),
        CheckConstraint("length(btrim(address)) > 0", name="ck_venues_address"),
        CheckConstraint(
            "court_type IN ('INDOOR', 'OUTDOOR', 'MIXED')", name="ck_venues_court_type"
        ),
        CheckConstraint("rating >= 0 AND rating <= 5", name="ck_venues_rating"),
        CheckConstraint("distance_km >= 0", name="ck_venues_distance_km"),
        CheckConstraint(
            "(opening_hour IS NULL AND closing_hour IS NULL) OR "
            "(opening_hour IS NOT NULL AND closing_hour IS NOT NULL "
            "AND opening_hour >= 0 AND opening_hour < closing_hour AND closing_hour <= 24)",
            name="ck_venues_operating_hours",
        ),
        Index("ix_venues_owner_id", "owner_id"),
        Index("ix_venues_owner_created", "owner_id", "created_at", "id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    address: Mapped[str | None] = mapped_column(Text)
    contact_phone: Mapped[str | None] = mapped_column(String(20))
    description: Mapped[str | None] = mapped_column(Text)
    amenities: Mapped[str | None] = mapped_column(Text)
    court_type: Mapped[str] = mapped_column(
        String(16), server_default=text("'INDOOR'"), default="INDOOR", nullable=False
    )
    rating: Mapped[float] = mapped_column(
        Float, server_default=text("4.5"), default=4.5, nullable=False
    )
    review_count: Mapped[int] = mapped_column(
        Integer, server_default=text("0"), default=0, nullable=False
    )
    distance_km: Mapped[float] = mapped_column(
        Float, server_default=text("0"), default=0.0, nullable=False
    )
    available_slots_today: Mapped[int] = mapped_column(
        Integer, server_default=text("0"), default=0, nullable=False
    )
    opening_hour: Mapped[int | None] = mapped_column(SmallInteger)
    closing_hour: Mapped[int | None] = mapped_column(SmallInteger)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )


class Court(Base):
    __tablename__ = "courts"
    __table_args__ = (
        CheckConstraint("length(btrim(name)) > 0", name="ck_courts_name"),
        CheckConstraint("hourly_price_vnd > 0", name="ck_courts_price"),
        CheckConstraint(
            "opening_hour >= 0 AND opening_hour < closing_hour AND closing_hour <= 24",
            name="ck_courts_operating_hours",
        ),
        Index("ix_courts_venue_active", "venue_id", "is_active"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    venue_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("venues.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    court_category: Mapped[str] = mapped_column(
        String(32), server_default=text("'STANDARD'"), default="STANDARD", nullable=False
    )
    description: Mapped[str | None] = mapped_column(Text)
    hourly_price_vnd: Mapped[int] = mapped_column(BigInteger, nullable=False)
    opening_hour: Mapped[int] = mapped_column(
        SmallInteger, server_default=text("6"), default=6, nullable=False
    )
    closing_hour: Mapped[int] = mapped_column(
        SmallInteger, server_default=text("22"), default=22, nullable=False
    )
    image_urls: Mapped[str] = mapped_column(
        Text, server_default=text("'[]'"), default="[]", nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, server_default=text("true"), default=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
