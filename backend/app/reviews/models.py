from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    SmallInteger,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        ForeignKeyConstraint(
            ["booking_id", "author_id"],
            ["bookings.id", "bookings.customer_id"],
            name="fk_reviews_booking_customer",
        ),
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    booking_id: Mapped[UUID] = mapped_column(unique=True)
    author_id: Mapped[UUID]
    rating: Mapped[int] = mapped_column(SmallInteger)
    comment: Mapped[str | None] = mapped_column(String(500))
    is_anonymous: Mapped[bool] = mapped_column(server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class ReviewTag(Base):
    __tablename__ = "review_tags"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    label: Mapped[str] = mapped_column(String(100), unique=True)
    sort_order: Mapped[int] = mapped_column(SmallInteger)
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))


class ReviewTagLink(Base):
    __tablename__ = "review_tag_links"
    review_id: Mapped[UUID] = mapped_column(ForeignKey("reviews.id"), primary_key=True)
    tag_id: Mapped[UUID] = mapped_column(ForeignKey("review_tags.id"), primary_key=True)


class ReviewMedia(Base):
    __tablename__ = "review_media"
    __table_args__ = (
        CheckConstraint("sort_order BETWEEN 1 AND 5", name="ck_review_media_position"),
        UniqueConstraint("review_id", "sort_order", name="uq_review_media_position"),
    )
    review_id: Mapped[UUID] = mapped_column(ForeignKey("reviews.id"), primary_key=True)
    media_id: Mapped[UUID] = mapped_column(ForeignKey("media_assets.id"), primary_key=True)
    sort_order: Mapped[int] = mapped_column(SmallInteger)
