from datetime import datetime
from uuid import UUID

from fastapi.responses import FileResponse
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.booking.eligibility import lock_reviewable_booking
from app.booking.models import Booking
from app.core.problems import ApiProblem
from app.identity.models import User
from app.media.service import owned_media, review_assets
from app.media.storage import asset_path
from app.reviews.models import Review, ReviewMedia, ReviewTag, ReviewTagLink
from app.reviews.schemas import (
    ReviewAttachment,
    ReviewInput,
    ReviewResponse,
    TagResponse,
    VenueReview,
    VenueReviewPage,
)
from app.venue.models import Court


def venue_ratings(db: Session, venue_ids: list[UUID]) -> dict[UUID, tuple[float, int]]:
    rows = db.execute(
        select(Court.venue_id, func.avg(Review.rating), func.count(Review.id))
        .select_from(Review)
        .join(Booking, Booking.id == Review.booking_id)
        .join(Court, Court.id == Booking.court_id)
        .where(Court.venue_id.in_(venue_ids))
        .group_by(Court.venue_id)
    )
    return {venue_id: (round(float(avg), 1), count) for venue_id, avg, count in rows}


def customer_review_summaries(customer_id: UUID):
    return (
        select(Review.booking_id, Review.id.label("review_id"), Review.rating, Review.comment)
        .where(Review.author_id == customer_id)
        .subquery()
    )


def active_tags(db: Session) -> list[TagResponse]:
    tags = db.scalars(
        select(ReviewTag).where(ReviewTag.is_active).order_by(ReviewTag.sort_order, ReviewTag.id)
    )
    return [TagResponse.model_validate(tag) for tag in tags]


def read_review(db: Session, customer_id: UUID, booking_id: UUID) -> ReviewResponse:
    review = db.scalar(
        select(Review).where(Review.booking_id == booking_id, Review.author_id == customer_id)
    )
    if review is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy đánh giá.")
    tags = db.scalars(
        select(ReviewTag)
        .join(ReviewTagLink)
        .where(ReviewTagLink.review_id == review.id)
        .order_by(ReviewTag.sort_order, ReviewTag.id)
    )
    ids = list(
        db.scalars(
            select(ReviewMedia.media_id)
            .where(ReviewMedia.review_id == review.id)
            .order_by(ReviewMedia.sort_order)
        )
    )
    assets = owned_media(db, customer_id, ids)
    return ReviewResponse(
        id=review.id,
        booking_id=booking_id,
        rating=review.rating,
        comment=review.comment,
        is_anonymous=review.is_anonymous,
        created_at=review.created_at,
        tags=[TagResponse.model_validate(tag) for tag in tags],
        media=[assets[i] for i in ids],
    )


def submit_review(
    db: Session, customer_id: UUID, booking_id: UUID, body: ReviewInput, now: datetime
) -> ReviewResponse:
    lock_reviewable_booking(db, customer_id, booking_id, now)
    if db.scalar(select(Review.id).where(Review.booking_id == booking_id)) is not None:
        raise ApiProblem(409, "ALREADY_REVIEWED", "Lượt chơi này đã được đánh giá.")
    if body.tag_ids:
        active = set(
            db.scalars(
                select(ReviewTag.id)
                .where(ReviewTag.id.in_(body.tag_ids), ReviewTag.is_active)
                .with_for_update(read=True)
            )
        )
        if active != set(body.tag_ids):
            raise ApiProblem(422, "INVALID_REVIEW_TAG", "Thẻ đánh giá không hợp lệ.")
    if set(owned_media(db, customer_id, body.media_ids)) != set(body.media_ids):
        raise ApiProblem(422, "INVALID_REVIEW_MEDIA", "Tệp đính kèm không hợp lệ.")
    review = Review(
        booking_id=booking_id,
        author_id=customer_id,
        rating=body.rating,
        comment=body.comment,
        is_anonymous=body.is_anonymous,
        created_at=now,
    )
    db.add(review)
    db.flush()
    db.add_all(ReviewTagLink(review_id=review.id, tag_id=i) for i in body.tag_ids)
    db.add_all(
        ReviewMedia(review_id=review.id, media_id=i, sort_order=n)
        for n, i in enumerate(body.media_ids, 1)
    )
    result = read_review(db, customer_id, booking_id)
    db.commit()
    return result


def _review_attachments():
    assets = review_assets()
    return (
        select(
            ReviewMedia.review_id,
            ReviewMedia.sort_order,
            assets.c.mime_type,
            assets.c.storage_key,
        )
        .select_from(ReviewMedia)
        .join(Review, Review.id == ReviewMedia.review_id)
        .join(assets, assets.c.id == ReviewMedia.media_id)
        .where(assets.c.uploaded_by == Review.author_id)
    )


def review_attachment(db: Session, venue_id: UUID, review_id: UUID, position: int) -> FileResponse:
    row = db.execute(
        _review_attachments()
        .join(Booking, Booking.id == Review.booking_id)
        .join(Court, Court.id == Booking.court_id)
        .where(
            Court.venue_id == venue_id,
            ReviewMedia.review_id == review_id,
            ReviewMedia.sort_order == position,
        )
    ).one_or_none()
    if row is None or not (path := asset_path(row.storage_key)).is_file():
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy tệp đánh giá.")
    return FileResponse(
        path,
        media_type=row.mime_type,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


def venue_reviews(db: Session, venue_id: UUID, page: int, size: int) -> VenueReviewPage:
    # Match the rating aggregate, including older bookings on since-retired courts.
    source = (
        select(Review, Court.name, case((Review.is_anonymous, None), else_=User.full_name))
        .select_from(Review)
        .join(Booking, Booking.id == Review.booking_id)
        .join(Court, Court.id == Booking.court_id)
        .join(User, User.id == Review.author_id)
        .where(Court.venue_id == venue_id)
    )
    total = db.scalar(select(func.count()).select_from(source.subquery()))
    rows = db.execute(
        source.order_by(Review.created_at.desc(), Review.id.desc()).offset(page * size).limit(size)
    ).all()
    tags: dict[UUID, list[TagResponse]] = {review.id: [] for review, _, _ in rows}
    attachments: dict[UUID, list[ReviewAttachment]] = {key: [] for key in tags}
    if tags:
        for file in db.execute(
            _review_attachments()
            .where(ReviewMedia.review_id.in_(list(tags)))
            .order_by(ReviewMedia.sort_order)
        ):
            attachments[file.review_id].append(
                ReviewAttachment(position=file.sort_order, mime_type=file.mime_type)
            )
        for review_id, tag in db.execute(
            select(ReviewTagLink.review_id, ReviewTag)
            .join(ReviewTag, ReviewTag.id == ReviewTagLink.tag_id)
            .where(ReviewTagLink.review_id.in_(list(tags)))
            .order_by(ReviewTag.sort_order, ReviewTag.id)
        ):
            tags[review_id].append(TagResponse.model_validate(tag))
    return VenueReviewPage(
        items=[
            VenueReview(
                id=review.id,
                court_name=court,
                author_name=name,
                rating=review.rating,
                comment=review.comment,
                created_at=review.created_at,
                tags=tags[review.id],
                attachments=attachments[review.id],
            )
            for review, court, name in rows
        ],
        page=page,
        size=size,
        total_elements=total or 0,
    )
