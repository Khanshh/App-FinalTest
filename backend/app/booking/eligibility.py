from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.problems import ApiProblem


def lock_reviewable_booking(
    db: Session, customer_id: UUID, booking_id: UUID, now: datetime
) -> None:
    booking = db.scalar(
        select(Booking)
        .where(Booking.id == booking_id, Booking.customer_id == customer_id)
        .with_for_update()
    )
    if booking is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy lịch đặt.")
    if booking.status != "CONFIRMED" or booking.end_at > now:
        raise ApiProblem(
            409, "BOOKING_NOT_REVIEWABLE", "Chỉ được đánh giá lượt chơi đã xác nhận và đã kết thúc."
        )
