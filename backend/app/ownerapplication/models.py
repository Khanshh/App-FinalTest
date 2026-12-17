from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class OwnerApplication(Base):
    __tablename__ = "owner_applications"
    __table_args__ = (
        CheckConstraint(
            "length(btrim(applicant_name)) > 0", name="ck_owner_applications_applicant_name"
        ),
        CheckConstraint("length(btrim(venue_name)) > 0", name="ck_owner_applications_venue_name"),
        CheckConstraint("hourly_price_vnd > 0", name="ck_owner_applications_hourly_price"),
        CheckConstraint("length(btrim(address)) > 0", name="ck_owner_applications_address"),
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_owner_applications_status",
        ),
        Index("ix_owner_applications_user_created", "applicant_user_id", text("created_at DESC")),
        Index("ix_owner_applications_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    applicant_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    application_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    applicant_name: Mapped[str] = mapped_column(String(120), nullable=False)
    venue_name: Mapped[str] = mapped_column(String(150), nullable=False)
    hourly_price_vnd: Mapped[int] = mapped_column(BigInteger, nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(20))
    attachment_urls: Mapped[str] = mapped_column(
        Text, server_default=text("'[]'"), default="[]", nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(16), server_default=text("'PENDING'"), default="PENDING", nullable=False
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_venue_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("venues.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
