from datetime import datetime
from uuid import UUID, uuid4

from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, selectinload

from app.identity.models import User, UserRole
from app.identity.sessions import utc_now
from app.media.images import image_file, image_id, require_images
from app.ownerapplication.models import (
    OwnerApplication,
    OwnerApplicationDocument,
    OwnerApplicationReview,
)
from app.ownerapplication.schemas import (
    ApplicationDetailResponse,
    ApplicationDocumentDto,
    ApplicationListResponse,
    ApplicationReviewDto,
    ApplicationSummaryDto,
    ApproveApplicationResponse,
    OwnerApplicationCreateRequest,
    OwnerApplicationDto,
    OwnerApplicationUpdateRequest,
    RejectApplicationResponse,
)
from app.venue.models import Court, Venue


class OwnerApplicationError(Exception):
    def __init__(self, status: int, code: str, detail: str):
        super().__init__(detail)
        self.status = status
        self.code = code
        self.detail = detail


def _to_summary(app: OwnerApplication, reviewer_email: str | None) -> ApplicationSummaryDto:
    return ApplicationSummaryDto(
        id=app.id,
        applicantUserId=app.applicant_user_id,
        applicantName=app.applicant_name,
        applicantPhone=app.applicant_phone or "",
        applicantEmail=app.applicant_email,
        facilityName=app.facility_name,
        facilityAddress=app.facility_address,
        status=app.status,
        rejectionReason=app.rejection_reason,
        reviewerEmail=reviewer_email,
        submittedAt=app.submitted_at,
        reviewedAt=app.reviewed_at,
    )


def _to_document_dto(doc: OwnerApplicationDocument) -> ApplicationDocumentDto:
    return ApplicationDocumentDto(
        id=doc.id,
        docType=doc.doc_type,
        title=doc.title,
        fileMeta=doc.file_meta,
        fileUrl=doc.file_url,
        viewedByAdmin=doc.viewed_by_admin,
    )


def list_applications(db: Session) -> ApplicationListResponse:
    pending_rows = db.execute(
        select(OwnerApplication, User.email)
        .outerjoin(User, User.id == OwnerApplication.reviewer_user_id)
        .where(OwnerApplication.status == "PENDING")
        .order_by(OwnerApplication.submitted_at.desc())
    ).all()

    processed_rows = db.execute(
        select(OwnerApplication, User.email)
        .outerjoin(User, User.id == OwnerApplication.reviewer_user_id)
        .where(OwnerApplication.status.in_(("APPROVED", "REJECTED")))
        .order_by(OwnerApplication.reviewed_at.desc())
        .limit(20)
    ).all()

    return ApplicationListResponse(
        pending=[_to_summary(app, email) for app, email in pending_rows],
        processed=[_to_summary(app, email) for app, email in processed_rows],
    )


def get_application_detail(db: Session, application_id: UUID) -> ApplicationDetailResponse:
    row = db.execute(
        select(OwnerApplication, User.email)
        .outerjoin(User, User.id == OwnerApplication.reviewer_user_id)
        .where(OwnerApplication.id == application_id)
    ).first()
    if row is None:
        raise OwnerApplicationError(404, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ đăng ký.")

    app, reviewer_email = row
    docs = db.scalars(
        select(OwnerApplicationDocument)
        .where(OwnerApplicationDocument.application_id == application_id)
        .order_by(OwnerApplicationDocument.created_at, OwnerApplicationDocument.mobile_position)
    ).all()
    review_rows = db.execute(
        select(OwnerApplicationReview, User.email)
        .outerjoin(User, User.id == OwnerApplicationReview.reviewer_user_id)
        .where(OwnerApplicationReview.application_id == application_id)
        .order_by(OwnerApplicationReview.created_at.desc())
    ).all()

    return ApplicationDetailResponse(
        id=app.id,
        applicantUserId=app.applicant_user_id,
        applicantName=app.applicant_name,
        applicantPhone=app.applicant_phone or "",
        applicantEmail=app.applicant_email,
        reviewerEmail=reviewer_email,
        facilityName=app.facility_name,
        facilityAddress=app.facility_address,
        facilityDescription=app.facility_description,
        facilityCourtType=app.facility_court_type,
        facilityPhotoCount=app.facility_photo_count,
        status=app.status,
        rejectionReason=app.rejection_reason,
        approvedVenueId=app.approved_venue_id,
        submittedAt=app.submitted_at,
        reviewedAt=app.reviewed_at,
        documents=[_to_document_dto(doc) for doc in docs],
        reviews=[
            ApplicationReviewDto(
                id=review.id,
                reviewerUserId=review.reviewer_user_id,
                reviewerEmail=email,
                decision=review.decision,
                reason=review.reason,
                createdAt=review.created_at,
            )
            for review, email in review_rows
        ],
    )


def application_image(db: Session, application_id: UUID, document_id: UUID) -> FileResponse:
    row = db.execute(
        select(OwnerApplication.applicant_user_id, OwnerApplicationDocument.file_url)
        .join(
            OwnerApplicationDocument, OwnerApplicationDocument.application_id == OwnerApplication.id
        )
        .where(OwnerApplication.id == application_id, OwnerApplicationDocument.id == document_id)
    ).one_or_none()
    if row is None or not (asset_id := image_id(row.file_url)):
        raise OwnerApplicationError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy ảnh xác minh.")
    return image_file(db, row.applicant_user_id, asset_id, "application")


def mark_document_viewed(
    db: Session, application_id: UUID, document_id: UUID
) -> ApplicationDocumentDto:
    doc = db.scalar(
        select(OwnerApplicationDocument).where(
            OwnerApplicationDocument.id == document_id,
            OwnerApplicationDocument.application_id == application_id,
        )
    )
    if doc is None:
        raise OwnerApplicationError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy tệp xác minh.")

    if not doc.viewed_by_admin:
        doc.viewed_by_admin = True
        db.commit()
        db.refresh(doc)

    return _to_document_dto(doc)


def _grant_owner(db: Session, app: OwnerApplication, now: datetime) -> Venue:
    db.execute(
        pg_insert(UserRole)
        .values(user_id=app.applicant_user_id, role_code="OWNER", granted_at=now)
        .on_conflict_do_nothing(index_elements=["user_id", "role_code"])
    )
    # Older Admin applications have no price. Keep their venue unconfigured.
    has_price = app.hourly_price_vnd is not None
    venue = Venue(
        owner_id=app.applicant_user_id,
        name=app.facility_name,
        address=app.facility_address,
        contact_phone=app.applicant_phone,
        description=app.facility_description,
        court_type=app.facility_court_type,
        opening_hour=6 if has_price else None,
        closing_hour=22 if has_price else None,
    )
    db.add(venue)
    db.flush()
    if has_price:
        db.add(
            Court(
                venue_id=venue.id,
                name="Sân 1",
                court_category="Sân đôi",
                hourly_price_vnd=app.hourly_price_vnd,
                opening_hour=venue.opening_hour,
                closing_hour=venue.closing_hour,
            )
        )
    app.status = "APPROVED"
    app.approved_venue_id = venue.id
    app.rejection_reason = None
    app.reviewed_at = now
    app.updated_at = now
    return venue


def approve_application(
    db: Session,
    application_id: UUID,
    reviewer_user_id: UUID,
    reviewer_email: str,
) -> ApproveApplicationResponse:
    try:
        app = db.scalar(
            select(OwnerApplication).where(OwnerApplication.id == application_id).with_for_update()
        )
        if app is None:
            raise OwnerApplicationError(
                404, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ đăng ký."
            )
        if app.status != "PENDING":
            raise OwnerApplicationError(
                409,
                "APPLICATION_ALREADY_PROCESSED",
                "Hồ sơ này đã được xử lý trước đó.",
            )

        now = utc_now()
        venue = _grant_owner(db, app, now)
        app.reviewer_user_id = reviewer_user_id
        db.add(
            OwnerApplicationReview(
                application_id=app.id,
                reviewer_user_id=reviewer_user_id,
                decision="APPROVED",
                reason=None,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return ApproveApplicationResponse(
        applicationId=app.id,
        status=app.status,
        applicantUserId=app.applicant_user_id,
        applicantName=app.applicant_name,
        venueId=venue.id,
        facilityName=venue.name,
        reviewerEmail=reviewer_email,
        reviewedAt=now,
    )


def reject_application(
    db: Session,
    application_id: UUID,
    reviewer_user_id: UUID,
    reviewer_email: str,
    reason: str,
) -> RejectApplicationResponse:
    cleaned_reason = reason.strip()
    if not cleaned_reason:
        raise OwnerApplicationError(422, "INVALID_REASON", "Vui lòng nhập lý do từ chối.")

    try:
        app = db.scalar(
            select(OwnerApplication).where(OwnerApplication.id == application_id).with_for_update()
        )
        if app is None:
            raise OwnerApplicationError(
                404, "APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ đăng ký."
            )
        if app.status != "PENDING":
            raise OwnerApplicationError(
                409,
                "APPLICATION_ALREADY_PROCESSED",
                "Hồ sơ này đã được xử lý trước đó.",
            )

        now = utc_now()
        app.status = "REJECTED"
        app.reviewer_user_id = reviewer_user_id
        app.rejection_reason = cleaned_reason
        app.reviewed_at = now
        app.updated_at = now

        db.add(
            OwnerApplicationReview(
                application_id=app.id,
                reviewer_user_id=reviewer_user_id,
                decision="REJECTED",
                reason=cleaned_reason,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return RejectApplicationResponse(
        applicationId=app.id,
        status=app.status,
        reason=cleaned_reason,
        reviewerEmail=reviewer_email,
        reviewedAt=now,
    )


class ApplicationNotFoundError(Exception):
    pass


class ApplicationStateError(Exception):
    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


def _mobile_documents(attachments: list[str]) -> list[OwnerApplicationDocument]:
    return [
        OwnerApplicationDocument(
            doc_type="OTHER",
            title=f"Tệp đính kèm {position}",
            file_meta="Ảnh",
            file_url=url,
            mobile_position=position,
        )
        for position, url in enumerate(attachments, start=1)
    ]


def _to_dto(app_row: OwnerApplication) -> OwnerApplicationDto:
    return OwnerApplicationDto(
        id=app_row.id,
        applicationCode=app_row.application_code or str(app_row.id),
        applicantName=app_row.applicant_name,
        venueName=app_row.facility_name,
        hourlyPriceVnd=str(app_row.hourly_price_vnd)
        if app_row.hourly_price_vnd is not None
        else "",
        address=app_row.facility_address,
        contactPhone=app_row.applicant_phone,
        attachments=[
            doc.file_url
            for doc in app_row.documents
            if doc.mobile_position is not None and doc.file_url is not None
        ],
        status=app_row.status,  # type: ignore[arg-type]
        rejectionReason=app_row.rejection_reason,
        createdVenueId=app_row.approved_venue_id,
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
        db.execute(select(User.id).where(User.id == user.id).with_for_update())
        existing_pending = db.scalars(
            select(OwnerApplication).where(
                OwnerApplication.applicant_user_id == user.id,
                OwnerApplication.status == "PENDING",
                OwnerApplication.facility_name == body.venueName,
            )
        ).first()
        if existing_pending is not None:
            raise ApplicationStateError("Bạn đã gửi hồ sơ chờ duyệt cho cơ sở này.")

        require_images(db, user.id, body.attachments, "application")
        application = OwnerApplication(
            applicant_user_id=user.id,
            application_code=_generate_application_code(),
            applicant_name=body.applicantName,
            applicant_email=user.email,
            submitted_at=now,
            facility_name=body.venueName,
            hourly_price_vnd=int(body.hourlyPriceVnd),
            facility_address=body.address,
            applicant_phone=(body.contactPhone or user.phone or "").strip() or None,
            documents=_mobile_documents(body.attachments),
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
        .options(selectinload(OwnerApplication.documents))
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
        application = db.get(OwnerApplication, application_id, with_for_update=True)
        if application is None or application.applicant_user_id != user.id:
            raise ApplicationNotFoundError
        if application.status == "APPROVED":
            raise ApplicationStateError("Hồ sơ đã được duyệt, không thể chỉnh sửa.")

        if "applicantName" in fields and body.applicantName is not None:
            application.applicant_name = body.applicantName
        if "venueName" in fields and body.venueName is not None:
            application.facility_name = body.venueName
        if "hourlyPriceVnd" in fields and body.hourlyPriceVnd is not None:
            application.hourly_price_vnd = int(body.hourlyPriceVnd)
        if "address" in fields and body.address is not None:
            application.facility_address = body.address
        if "contactPhone" in fields:
            application.applicant_phone = (body.contactPhone or "").strip() or None
        if "attachments" in fields and body.attachments is not None:
            require_images(db, user.id, body.attachments, "application")
            application.documents = [
                doc for doc in application.documents if doc.mobile_position is None
            ] + _mobile_documents(body.attachments)

        application.status = "PENDING"
        application.reviewer_user_id = None
        application.reviewed_at = None
        application.submitted_at = now
        application.rejection_reason = None
        application.updated_at = now
        db.flush()
        dto = _to_dto(application)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise
