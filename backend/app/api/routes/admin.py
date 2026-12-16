from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.admin_auth import AdminIdentity, require_admin
from app.core.database import get_db
from app.ownerapplication.schemas import (
    ApplicationDetailResponse,
    ApplicationDocumentDto,
    ApplicationListResponse,
    ApproveApplicationResponse,
    RejectApplicationRequest,
    RejectApplicationResponse,
)
from app.ownerapplication.service import (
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
