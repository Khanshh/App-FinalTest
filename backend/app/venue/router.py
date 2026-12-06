from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.exc import SQLAlchemyError

from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database, require_roles
from app.identity.models import User
from app.venue.schemas import VenueCreateRequest, VenueResponse
from app.venue.service import create_venue

router = APIRouter(prefix="/owner/venues")
OwnerUser = Annotated[User, Depends(require_roles("OWNER"))]


@router.post("", response_model=VenueResponse, status_code=201)
def create_owner_venue(
    body: VenueCreateRequest,
    user: OwnerUser,
    db: Database,
) -> VenueResponse:
    try:
        venue = create_venue(db, owner_id=user.id, name=body.name)
        db.commit()
        db.refresh(venue)
        return VenueResponse(id=venue.id, name=venue.name)
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(503, "VENUE_UNAVAILABLE", "Tạm thời chưa thể tạo cơ sở.") from None
