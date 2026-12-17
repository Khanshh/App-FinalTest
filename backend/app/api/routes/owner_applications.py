from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.account import _resolve_user
from app.api.routes.otp import problem
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.ownerapplication.schemas import (
    OwnerApplicationCreateRequest,
    OwnerApplicationDto,
    OwnerApplicationUpdateRequest,
)
from app.ownerapplication.service import (
    ApplicationNotFoundError,
    ApplicationStateError,
    auto_approve_owner_application,
    create_owner_application,
    list_my_applications,
    update_owner_application,
)

router = APIRouter(prefix="/owner-applications")
Database = Annotated[Session, Depends(get_db)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


@router.get("/me", response_model=list[OwnerApplicationDto])
def get_my_owner_applications(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_my_applications(db, user)
    except SQLAlchemyError:
        return problem(503, "APPLICATION_UNAVAILABLE", "Tạm thời chưa thể tải hồ sơ chủ sân.")


@router.post("", response_model=OwnerApplicationDto, status_code=201)
def submit_owner_application(
    body: OwnerApplicationCreateRequest, response: Response, db: Database, bearer: Bearer
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return create_owner_application(db, user, body)
    except ApplicationStateError as exc:
        return problem(409, "APPLICATION_CONFLICT", exc.detail)
    except SQLAlchemyError:
        return problem(
            503, "APPLICATION_UNAVAILABLE", "Tạm thời chưa thể gửi hồ sơ đăng ký chủ sân."
        )


@router.patch("/{application_id}", response_model=OwnerApplicationDto)
def patch_owner_application(
    application_id: UUID,
    body: OwnerApplicationUpdateRequest,
    response: Response,
    db: Database,
    bearer: Bearer,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return update_owner_application(db, user, application_id, body)
    except ApplicationNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hồ sơ đăng ký chủ sân.")
    except ApplicationStateError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "APPLICATION_UNAVAILABLE", "Tạm thời chưa thể cập nhật hồ sơ chủ sân.")


@router.post("/{application_id}/auto-approve", response_model=OwnerApplicationDto)
def post_auto_approve_owner_application(
    application_id: UUID,
    response: Response,
    db: Database,
    bearer: Bearer,
    settings: Annotated[Settings, Depends(get_settings)],
):
    if settings.app_env != "local":
        return problem(404, "RESOURCE_NOT_FOUND", "Không hỗ trợ tự duyệt hồ sơ.")
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return auto_approve_owner_application(db, user, application_id)
    except ApplicationNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hồ sơ đăng ký chủ sân.")
    except ApplicationStateError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "APPLICATION_UNAVAILABLE", "Tạm thời chưa thể duyệt hồ sơ chủ sân.")
