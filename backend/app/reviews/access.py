from uuid import UUID

from sqlalchemy import select

from app.reviews.models import Review, ReviewMedia


def reviewed_media_ids(author_id: UUID):
    return select(ReviewMedia.media_id).join(Review).where(Review.author_id == author_id)
