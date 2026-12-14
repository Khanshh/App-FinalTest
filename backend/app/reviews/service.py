from uuid import UUID

from sqlalchemy import select

from app.reviews.models import Review


def customer_review_summaries(customer_id: UUID):
    return (
        select(Review.booking_id, Review.id.label("review_id"), Review.rating, Review.comment)
        .where(Review.author_id == customer_id)
        .subquery()
    )
