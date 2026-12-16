from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.identity.models import User, UserRole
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
    RejectApplicationResponse,
)
from app.venue.models import Venue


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
        applicantPhone=app.applicant_phone,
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
        .order_by(OwnerApplicationDocument.created_at.asc())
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
        applicantPhone=app.applicant_phone,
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

        db.execute(
            pg_insert(UserRole)
            .values(user_id=app.applicant_user_id, role_code="OWNER")
            .on_conflict_do_nothing(index_elements=["user_id", "role_code"])
        )

        venue = Venue(
            owner_id=app.applicant_user_id,
            name=app.facility_name,
            address=app.facility_address,
            contact_phone=app.applicant_phone,
            description=app.facility_description,
            court_type=app.facility_court_type,
        )
        db.add(venue)
        db.flush()

        now = datetime.now(UTC)
        app.status = "APPROVED"
        app.reviewer_user_id = reviewer_user_id
        app.approved_venue_id = venue.id
        app.rejection_reason = None
        app.reviewed_at = now
        app.updated_at = now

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

        now = datetime.now(UTC)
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
