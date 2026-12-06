from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.venue.models import Venue


@dataclass(frozen=True)
class VenueChatTarget:
    id: UUID
    owner_id: UUID
    name: str


def create_venue(db: Session, *, owner_id: UUID, name: str) -> Venue:
    """Add a venue to the caller's transaction; the caller owns commit/rollback."""
    venue = Venue(owner_id=owner_id, name=name)
    db.add(venue)
    db.flush()
    return venue


def get_chat_target(
    db: Session,
    venue_id: UUID,
    *,
    lock: bool = False,
) -> VenueChatTarget | None:
    query = select(Venue).where(Venue.id == venue_id)
    if lock:
        query = query.with_for_update()
    venue = db.scalar(query)
    if venue is None:
        return None
    return VenueChatTarget(id=venue.id, owner_id=venue.owner_id, name=venue.name)


def get_chat_targets(db: Session, venue_ids: set[UUID]) -> dict[UUID, VenueChatTarget]:
    if not venue_ids:
        return {}
    venues = db.scalars(select(Venue).where(Venue.id.in_(venue_ids))).all()
    return {
        venue.id: VenueChatTarget(id=venue.id, owner_id=venue.owner_id, name=venue.name)
        for venue in venues
    }
