from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.schemas import (
    AccountOverviewDto,
    CustomerPromotionDto,
    OwnerPromotionCreateRequest,
    OwnerPromotionDto,
    OwnerPromotionListDto,
    OwnerPromotionUpdateRequest,
    OwnerQrDto,
    OwnerQrUpsertRequest,
    ProfileDto,
    ProfileUpdateRequest,
    PromotionStatus,
    SupportTicketCreateRequest,
    SupportTicketDto,
)
from app.account.service import (
    ForbiddenError,
    ResourceNotFoundError,
    ValidationRuleError,
    create_owner_promotion,
    create_support_ticket,
    get_account_overview,
    get_profile,
    list_customer_promotions,
    list_owner_promotions,
    list_owner_qrs,
    list_support_tickets,
    update_owner_promotion,
    update_profile,
    upsert_owner_qr,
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


@router.get("/owner/payment-qrs", response_model=list[OwnerQrDto])
def get_owner_qrs(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_owner_qrs(db, user)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể xem mã QR nhận tiền.")
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tải mã QR nhận tiền.")


@router.put("/owner/payment-qrs", response_model=OwnerQrDto)
def save_owner_qr(body: OwnerQrUpsertRequest, response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return upsert_owner_qr(db, user, body)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể lưu mã QR nhận tiền.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy mã QR thuộc quyền sở hữu.")
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể lưu mã QR nhận tiền.")


@router.get("/promotions", response_model=list[CustomerPromotionDto])
def get_customer_promotions(response: Response, db: Database, bearer: Bearer):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_customer_promotions(db)
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tải danh sách ưu đãi.")


@router.get("/owner/promotions", response_model=OwnerPromotionListDto)
def get_owner_promotions(
    response: Response,
    db: Database,
    bearer: Bearer,
    status: Annotated[PromotionStatus | None, Query()] = None,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return list_owner_promotions(db, user, status=status)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể xem ưu đãi của sân.")
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tải danh sách ưu đãi.")


@router.post("/owner/promotions", response_model=OwnerPromotionDto, status_code=201)
def post_owner_promotion(
    body: OwnerPromotionCreateRequest, response: Response, db: Database, bearer: Bearer
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return create_owner_promotion(db, user, body)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể tạo ưu đãi.")
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể tạo chương trình ưu đãi.")


@router.patch("/owner/promotions/{promotion_id}", response_model=OwnerPromotionDto)
def patch_owner_promotion(
    promotion_id: UUID,
    body: OwnerPromotionUpdateRequest,
    response: Response,
    db: Database,
    bearer: Bearer,
):
    user = _resolve_user(db, bearer)
    if isinstance(user, Response):
        return user
    response.headers["Cache-Control"] = "no-store"
    try:
        return update_owner_promotion(db, user, promotion_id, body)
    except ForbiddenError:
        return problem(403, "FORBIDDEN", "Chỉ chủ sân đã duyệt mới có thể chỉnh sửa ưu đãi.")
    except ResourceNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ưu đãi thuộc quyền sở hữu.")
    except ValidationRuleError as exc:
        return problem(400, "VALIDATION_ERROR", exc.detail)
    except SQLAlchemyError:
        return problem(503, "ACCOUNT_UNAVAILABLE", "Tạm thời chưa thể cập nhật ưu đãi.")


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
