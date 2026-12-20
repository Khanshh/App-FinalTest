from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.admin_directory.schemas import (
    AdminOwnerDetailResponse,
    AdminOwnerListResponse,
    AdminSummaryResponse,
    AdminUserDetailResponse,
    AdminUserListResponse,
)
from app.admin_directory.service import (
    get_admin_summary,
    get_owner_detail,
    get_user_detail,
    list_owners,
    list_users,
)
from app.api.admin_auth import AdminIdentity, require_admin
from app.booking.revenue import RevenuePage, platform_revenue
from app.core.database import get_db
from app.identity.sessions import utc_now
from app.ownerapplication.schemas import (
    ApplicationDetailResponse,
    ApplicationDocumentDto,
    ApplicationListResponse,
    ApproveApplicationResponse,
    RejectApplicationRequest,
    RejectApplicationResponse,
)
from app.ownerapplication.service import (
    application_image,
    approve_application,
    get_application_detail,
    list_applications,
    mark_document_viewed,
    reject_application,
)

router = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])


class AdminMeResponse(BaseModel):
    userId: UUID
    email: str
    roles: list[str]


@router.get("/me", response_model=AdminMeResponse)
def admin_me(response: Response, admin: Annotated[AdminIdentity, Depends(require_admin)]):
    response.headers["Cache-Control"] = "no-store"
    return AdminMeResponse(userId=admin.user_id, email=admin.email, roles=admin.roles)


@router.get("/applications", response_model=ApplicationListResponse)
def admin_list_applications(db: Annotated[Session, Depends(get_db)]):
    return list_applications(db)


@router.get("/applications/{application_id}", response_model=ApplicationDetailResponse)
def admin_get_application(application_id: UUID, db: Annotated[Session, Depends(get_db)]):
    return get_application_detail(db, application_id)


@router.patch(
    "/applications/{application_id}/documents/{document_id}/viewed",
    response_model=ApplicationDocumentDto,
)
def admin_mark_application_document_viewed(
    application_id: UUID,
    document_id: UUID,
    db: Annotated[Session, Depends(get_db)],
):
    return mark_document_viewed(db, application_id, document_id)


@router.get("/applications/{application_id}/documents/{document_id}/image")
def admin_document_image(
    application_id: UUID, document_id: UUID, db: Annotated[Session, Depends(get_db)]
) -> FileResponse:
    return application_image(db, application_id, document_id)


@router.post("/applications/{application_id}/approve", response_model=ApproveApplicationResponse)
def admin_approve_application(
    application_id: UUID,
    admin: Annotated[AdminIdentity, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
):
    return approve_application(db, application_id, admin.user_id, admin.email)


@router.post("/applications/{application_id}/reject", response_model=RejectApplicationResponse)
def admin_reject_application(
    application_id: UUID,
    payload: RejectApplicationRequest,
    admin: Annotated[AdminIdentity, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
):
    return reject_application(db, application_id, admin.user_id, admin.email, payload.reason)


@router.get("/summary", response_model=AdminSummaryResponse)
def admin_summary(db: Annotated[Session, Depends(get_db)]):
    return get_admin_summary(db)


@router.get("/owners", response_model=AdminOwnerListResponse)
def admin_list_owners(
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query()] = None,
):
    return list_owners(db, q)


@router.get("/owners/{owner_id}", response_model=AdminOwnerDetailResponse)
def admin_get_owner(owner_id: UUID, db: Annotated[Session, Depends(get_db)]):
    return get_owner_detail(db, owner_id)


@router.get("/users", response_model=AdminUserListResponse)
def admin_list_users(
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query()] = None,
):
    return list_users(db, q)


@router.get("/users/{user_id}", response_model=AdminUserDetailResponse)
def admin_get_user(user_id: UUID, db: Annotated[Session, Depends(get_db)]):
    return get_user_detail(db, user_id)


@router.get("/revenue", response_model=RevenuePage)
def admin_revenue(
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    venue_id: Annotated[UUID | None, Query(alias="venueId")] = None,
    start: Annotated[date | None, Query(alias="fromDate")] = None,
    end: Annotated[date | None, Query(alias="toDate")] = None,
    page: Annotated[int, Query(ge=0)] = 0,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    response.headers["Cache-Control"] = "no-store"
    return platform_revenue(
        db, now=utc_now(), venue_id=venue_id, start=start, end=end, page=page, size=size
    )
