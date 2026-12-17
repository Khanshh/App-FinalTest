import json
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.identity.models import Role, User, UserRole
from app.identity.otp import utc_now
from app.ownerapplication.models import OwnerApplication
from app.ownerapplication.schemas import (
    OwnerApplicationCreateRequest,
    OwnerApplicationDto,
    OwnerApplicationUpdateRequest,
)
from app.venue.models import Court, Venue


class ApplicationNotFoundError(Exception):
    pass


class ApplicationStateError(Exception):
    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


def _parse_attachments(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(item) for item in parsed if isinstance(item, str)]
    except json.JSONDecodeError:
        pass
    return []


def _to_dto(app_row: OwnerApplication) -> OwnerApplicationDto:
    return OwnerApplicationDto(
        id=app_row.id,
        applicationCode=app_row.application_code,
        applicantName=app_row.applicant_name,
        venueName=app_row.venue_name,
        hourlyPriceVnd=str(app_row.hourly_price_vnd),
        address=app_row.address,
        contactPhone=app_row.contact_phone,
        attachments=_parse_attachments(app_row.attachment_urls),
        status=app_row.status,  # type: ignore[arg-type]
        rejectionReason=app_row.rejection_reason,
        createdVenueId=app_row.created_venue_id,
        createdAt=app_row.created_at,
        updatedAt=app_row.updated_at,
        reviewedAt=app_row.reviewed_at,
    )


def _generate_application_code() -> str:
    short = uuid4().hex[:6].upper()
    return f"HS-{short}"


def create_owner_application(
    db: Session, user: User, body: OwnerApplicationCreateRequest
) -> OwnerApplicationDto:
    now = utc_now()
    try:
        existing_pending = db.scalars(
            select(OwnerApplication).where(
                OwnerApplication.applicant_user_id == user.id,
                OwnerApplication.status == "PENDING",
                OwnerApplication.venue_name == body.venueName,
            )
        ).first()
        if existing_pending is not None:
            raise ApplicationStateError("Bạn đã gửi hồ sơ chờ duyệt cho cơ sở này.")

        application = OwnerApplication(
            applicant_user_id=user.id,
            application_code=_generate_application_code(),
            applicant_name=body.applicantName,
            venue_name=body.venueName,
            hourly_price_vnd=int(body.hourlyPriceVnd),
            address=body.address,
            contact_phone=body.contactPhone or user.phone,
            attachment_urls=json.dumps(body.attachments, ensure_ascii=False),
            status="PENDING",
            created_at=now,
            updated_at=now,
        )
        db.add(application)
        db.flush()
        dto = _to_dto(application)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def list_my_applications(db: Session, user: User) -> list[OwnerApplicationDto]:
    rows = db.scalars(
        select(OwnerApplication)
        .where(OwnerApplication.applicant_user_id == user.id)
        .order_by(OwnerApplication.created_at.desc(), OwnerApplication.id)
    ).all()
    return [_to_dto(row) for row in rows]


def update_owner_application(
    db: Session, user: User, application_id: UUID, body: OwnerApplicationUpdateRequest
) -> OwnerApplicationDto:
    fields = body.model_fields_set
    if not fields:
        raise ApplicationStateError("Cần cung cấp ít nhất một thông tin để cập nhật hồ sơ.")

    now = utc_now()
    try:
        application = db.get(OwnerApplication, application_id)
        if application is None or application.applicant_user_id != user.id:
            raise ApplicationNotFoundError
        if application.status == "APPROVED":
            raise ApplicationStateError("Hồ sơ đã được duyệt, không thể chỉnh sửa.")

        if "applicantName" in fields and body.applicantName is not None:
            application.applicant_name = body.applicantName
        if "venueName" in fields and body.venueName is not None:
            application.venue_name = body.venueName
        if "hourlyPriceVnd" in fields and body.hourlyPriceVnd is not None:
            application.hourly_price_vnd = int(body.hourlyPriceVnd)
        if "address" in fields and body.address is not None:
            application.address = body.address
        if "contactPhone" in fields:
            application.contact_phone = body.contactPhone
        if "attachments" in fields and body.attachments is not None:
            application.attachment_urls = json.dumps(body.attachments, ensure_ascii=False)

        application.status = "PENDING"
        application.rejection_reason = None
        application.updated_at = now
        db.flush()
        dto = _to_dto(application)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def auto_approve_owner_application(
    db: Session, user: User, application_id: UUID
) -> OwnerApplicationDto:
    """Tự động duyệt hồ sơ chủ sân (khi chưa có trang Admin): cấp role OWNER + tạo cơ sở ban đầu."""
    now = utc_now()
    try:
        db.execute(select(User.id).where(User.id == user.id).with_for_update())
        application = db.get(OwnerApplication, application_id, with_for_update=True)
        if application is None or application.applicant_user_id != user.id:
            raise ApplicationNotFoundError
        if application.status == "APPROVED":
            return _to_dto(application)
        if application.status != "PENDING":
            raise ApplicationStateError("Chỉ có thể tự động duyệt hồ sơ đang chờ duyệt.")

        # 1. Đảm bảo role OWNER tồn tại và cấp cho user
        if db.get(Role, "OWNER") is None:
            db.add(Role(code="OWNER"))
            db.flush()

        existing_role = db.scalars(
            select(UserRole).where(
                UserRole.user_id == user.id,
                UserRole.role_code == "OWNER",
            )
        ).first()
        if existing_role is None:
            db.add(UserRole(user_id=user.id, role_code="OWNER", granted_at=now))

        # 2. Tạo cơ sở ban đầu + Sân 1 mặc định cùng một transaction
        venue = Venue(
            id=uuid4(),
            owner_id=user.id,
            name=application.venue_name,
            address=application.address,
            contact_phone=application.contact_phone or user.phone or "0900000000",
            court_type="INDOOR",
            opening_hour=6,
            closing_hour=22,
            created_at=now,
            updated_at=now,
        )
        db.add(venue)
        db.flush()

        initial_court = Court(
            id=uuid4(),
            venue_id=venue.id,
            name="Sân 1",
            court_category="Sân đôi",
            hourly_price_vnd=application.hourly_price_vnd,
            opening_hour=6,
            closing_hour=22,
            image_urls=application.attachment_urls or "[]",
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        db.add(initial_court)

        # 3. Cập nhật trạng thái hồ sơ đã duyệt
        application.status = "APPROVED"
        application.reviewed_at = now
        application.created_venue_id = venue.id
        application.updated_at = now
        db.flush()
        dto = _to_dto(application)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise
