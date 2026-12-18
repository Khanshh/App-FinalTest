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
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class OwnerApplication(Base):
    __tablename__ = "owner_applications"
    __table_args__ = (
        CheckConstraint("hourly_price_vnd > 0", name="ck_owner_applications_hourly_price"),
        CheckConstraint("length(btrim(applicant_name)) > 0", name="ck_owner_app_name"),
        CheckConstraint("length(btrim(applicant_phone)) > 0", name="ck_owner_app_phone"),
        CheckConstraint(
            "applicant_email = lower(btrim(applicant_email)) AND length(applicant_email) > 0",
            name="ck_owner_app_email_normalized",
        ),
        CheckConstraint("length(btrim(facility_name)) > 0", name="ck_owner_app_facility_name"),
        CheckConstraint("length(btrim(facility_address)) > 0", name="ck_owner_app_facility_addr"),
        CheckConstraint(
            "facility_court_type IN ('INDOOR', 'OUTDOOR', 'MIXED')",
            name="ck_owner_app_court_type",
        ),
        CheckConstraint("facility_photo_count >= 0", name="ck_owner_app_photo_count"),
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_owner_app_status",
        ),
        CheckConstraint(
            "status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND length(btrim(rejection_reason)) > 0)",
            name="ck_owner_app_rejection_reason",
        ),
        Index("ix_owner_applications_status_submitted", "status", "submitted_at"),
        Index("ix_owner_applications_applicant_user_id", "applicant_user_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    applicant_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    application_code: Mapped[str | None] = mapped_column(String(24), unique=True)
    hourly_price_vnd: Mapped[int | None] = mapped_column(BigInteger)
    applicant_name: Mapped[str] = mapped_column(String(120), nullable=False)
    applicant_phone: Mapped[str | None] = mapped_column(String(20))
    applicant_email: Mapped[str] = mapped_column(String(254), nullable=False)
    facility_name: Mapped[str] = mapped_column(String(150), nullable=False)
    facility_address: Mapped[str] = mapped_column(Text, nullable=False)
    facility_description: Mapped[str | None] = mapped_column(Text)
    facility_court_type: Mapped[str] = mapped_column(
        String(16), server_default=text("'INDOOR'"), default="INDOOR", nullable=False
    )
    facility_photo_count: Mapped[int] = mapped_column(
        Integer, server_default=text("0"), default=0, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(16), server_default=text("'PENDING'"), default="PENDING", nullable=False
    )
    reviewer_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    approved_venue_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("venues.id", ondelete="RESTRICT"),
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )

    documents: Mapped[list["OwnerApplicationDocument"]] = relationship(
        cascade="all, delete-orphan", order_by="OwnerApplicationDocument.mobile_position"
    )


class OwnerApplicationDocument(Base):
    __tablename__ = "owner_application_documents"
    __table_args__ = (
        CheckConstraint(
            "doc_type IN ('CCCD_FRONT', 'CCCD_BACK', 'BUSINESS_LICENSE', 'FACILITY_PHOTO', 'OTHER')",
            name="ck_owner_app_doc_type",
        ),
        CheckConstraint("length(btrim(title)) > 0", name="ck_owner_app_doc_title"),
        CheckConstraint("length(btrim(file_meta)) > 0", name="ck_owner_app_doc_meta"),
        Index("ix_owner_app_docs_application_id", "application_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("owner_applications.id", ondelete="CASCADE"),
        nullable=False,
    )
    mobile_position: Mapped[int | None] = mapped_column(Integer)
    doc_type: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    file_meta: Mapped[str] = mapped_column(String(100), nullable=False)
    file_url: Mapped[str | None] = mapped_column(Text)
    viewed_by_admin: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false"), default=False, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )


class OwnerApplicationReview(Base):
    __tablename__ = "owner_application_reviews"
    __table_args__ = (
        CheckConstraint(
            "decision IN ('APPROVED', 'REJECTED')",
            name="ck_owner_app_review_decision",
        ),
        CheckConstraint(
            "decision <> 'REJECTED' OR (reason IS NOT NULL AND length(btrim(reason)) > 0)",
            name="ck_owner_app_review_reason",
        ),
        Index("ix_owner_app_reviews_application_id", "application_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("owner_applications.id", ondelete="CASCADE"),
        nullable=False,
    )
    reviewer_user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    decision: Mapped[str] = mapped_column(String(16), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
