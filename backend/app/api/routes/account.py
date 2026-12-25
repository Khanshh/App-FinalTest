from typing import Annotated

from fastapi import APIRouter, Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.schemas import (
    AccountOverviewDto,
    ProfileDto,
    ProfileUpdateRequest,
    SupportTicketCreateRequest,
    SupportTicketDto,
)
from app.account.service import (
    ResourceNotFoundError,
    ValidationRuleError,
    create_support_ticket,
    get_account_overview,
    get_profile,
    list_support_tickets,
    update_profile,
)
from app.api.routes.otp import problem
from app.api.routes.session import expired
from app.core.database import get_db
from app.identity.models import User
from app.identity.sessions import InvalidSession, current_user

router = APIRouter()
Database = Annotated[Session, Depends(get_db)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


def _resolve_user(db: Session, bearer: HTTPAuthorizationCredentials | None) -> User | Response:
    if bearer is None:
        return expired()
    try:
        return current_user(db, bearer.credentials)
    except InvalidSession:
        return expired()
    except SQLAlchemyError:
        return problem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể xác thực tài khoản.")


@router.get("/account/overview", response_model=AccountOverviewDto)
def account_overview(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return get_account_overview(db, user)
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tải tổng quan tài khoản.")


@router.get("/account/profile", response_model=ProfileDto)
def read_profile(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return get_profile(db, user)
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tải thông tin cá nhân.")


@router.patch("/account/profile", response_model=ProfileDto)
def patch_profile(body: ProfileUpdateRequest, response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return update_profile(db, user, body)
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy tài khoản.")
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể cập nhật thông tin cá nhân.")


@router.post("/support/tickets", response_model=SupportTicketDto, status_code=201)
def post_support_ticket(
    body: SupportTicketCreateRequest, response: Response, db: Database, bearer: Bearer
):
    user: User | None = None
    if bearer is not None:
        resolved = _resolve_user(db, bearer)
        if isinstance(resolved, Response):
            return resolved
        user = resolved
    response.headers["Cache-Control"] = "no-store"
    try:
        return create_support_ticket(db, user, body)
    except SQLAlchemyError:
        return problem(503, "SUPPORT_UNAVAILABLE", "Tạm thời chưa thể gửi yêu cầu hỗ trợ.")


@router.get("/support/tickets", response_model=list[SupportTicketDto])
def get_support_tickets(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_support_tickets(db, user)
    except SQLAlchemyError:
        return problem(503, "SUPPORT_UNAVAILABLE", "Tạm thời chưa thể tải lịch sử hỗ trợ.")
