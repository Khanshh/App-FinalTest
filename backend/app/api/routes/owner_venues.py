from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.service import ForbiddenError, ResourceNotFoundError, ValidationRuleError
from app.api.routes.account import _resolve_user
from app.api.routes.otp import problem
from app.booking.schemas import (
    OwnerBookingDetailDto,
    OwnerCourtCreateRequest,
    OwnerCourtDto,
    OwnerCourtUpdateRequest,
    OwnerVenueScheduleDto,
    OwnerVenuesOverviewDto,
)
from app.booking.service import (
    create_owner_court,
    get_owner_booking_detail,
    get_owner_venue_schedule,
    list_owner_venues,
    update_owner_court,
)
from app.core.database import get_db

router = APIRouter(prefix="/owner")
Database = Annotated[Session, Depends(get_db)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


@router.get("/venues", response_model=OwnerVenuesOverviewDto)
def get_owner_venues(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_owner_venues(db, user)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể quản lý cơ sở.")
    except SQLAlchemyError:
        return problem(503, "OWNER_VENUE_UNAVAILABLE", "Tạm thời chưa thể tải danh sách cơ sở.")


@router.get("/venues/{venue_id}/schedule", response_model=OwnerVenueScheduleDto)
def get_venue_schedule(
    venue_id: UUID,
    response: Response,
    db: Database,
    bearer: Bearer,
    date: Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}-\d{2}$")] = None,
    courtId: Annotated[UUID | None, Query()] = None,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return get_owner_venue_schedule(
            db, user, venue_id, booking_date=date, court_id=courtId
        )
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể xem lịch cơ sở.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở hoặc sân thuộc quyền sở hữu.")
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "OWNER_SCHEDULE_UNAVAILABLE", "Tạm thời chưa thể tải lịch đặt sân.")


@router.post("/venues/{venue_id}/courts", response_model=OwnerCourtDto, status_code=201)
def post_owner_court(
    venue_id: UUID,
    body: OwnerCourtCreateRequest,
    response: Response,
    db: Database,
    bearer: Bearer,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return create_owner_court(db, user, venue_id, body)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể thêm sân mới.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở thuộc quyền sở hữu.")
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "OWNER_COURT_UNAVAILABLE", "Tạm thời chưa thể tạo sân mới.")


@router.patch("/venues/{venue_id}/courts/{court_id}", response_model=OwnerCourtDto)
def patch_owner_court(
    venue_id: UUID,
    court_id: UUID,
    body: OwnerCourtUpdateRequest,
    response: Response,
    db: Database,
    bearer: Bearer,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return update_owner_court(db, user, venue_id, court_id, body)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể cập nhật sân.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy sân thuộc quyền sở hữu.")
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "OWNER_COURT_UNAVAILABLE", "Tạm thời chưa thể cập nhật sân.")


@router.get("/bookings/{booking_id}", response_model=OwnerBookingDetailDto)
def get_booking_detail(
    booking_id: UUID, response: Response, db: Database, bearer: Bearer
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return get_owner_booking_detail(db, user, booking_id)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Bạn không có quyền xem chi tiết lượt đặt này.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy lượt đặt sân.")
    except SQLAlchemyError:
        return problem(503, "OWNER_BOOKING_UNAVAILABLE", "Tạm thời chưa thể tải chi tiết lượt đặt.")
