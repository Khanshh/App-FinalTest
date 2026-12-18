from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.admin_directory.schemas import (
    AdminOwnerDetailResponse,
    AdminOwnerFacilityDto,
    AdminOwnerListResponse,
    AdminOwnerSummaryDto,
    AdminSummaryResponse,
    AdminUserBookingDto,
    AdminUserDetailResponse,
    AdminUserListResponse,
    AdminUserStatsDto,
    AdminUserSummaryDto,
)
from app.booking.statistics import CustomerStats, customer_stats, recent_bookings
from app.identity.models import User, UserRole
from app.identity.otp import utc_now
from app.ownerapplication.models import OwnerApplication
from app.venue.models import Court, Venue
from app.venue.service import public_court_conditions, public_venue_conditions


class AdminDirectoryError(Exception):
    def __init__(self, status: int, code: str, detail: str):
        super().__init__(detail)
        self.status = status
        self.code = code
        self.detail = detail


def _display_name(user: User) -> str:
    if user.full_name and user.full_name.strip():
        return user.full_name.strip()
    return user.email.split("@", 1)[0]


def get_admin_summary(db: Session) -> AdminSummaryResponse:
    pending_count = db.scalar(
        select(func.count(OwnerApplication.id)).where(OwnerApplication.status == "PENDING")
    )
    approved_count = db.scalar(
        select(func.count(OwnerApplication.id)).where(OwnerApplication.status == "APPROVED")
    )
    owners_count = db.scalar(
        select(func.count(UserRole.user_id)).where(UserRole.role_code == "OWNER")
    )
    users_count = db.scalar(select(func.count(User.id)))

    return AdminSummaryResponse(
        pendingApplicationsCount=int(pending_count or 0),
        approvedApplicationsCount=int(approved_count or 0),
        ownersCount=int(owners_count or 0),
        usersCount=int(users_count or 0),
    )


def list_owners(db: Session, q: str | None = None) -> AdminOwnerListResponse:
    total = int(
        db.scalar(select(func.count(UserRole.user_id)).where(UserRole.role_code == "OWNER")) or 0
    )

    stmt = (
        select(User, func.count(Venue.id).label("facility_count"))
        .join(UserRole, (UserRole.user_id == User.id) & (UserRole.role_code == "OWNER"))
        .outerjoin(Venue, Venue.owner_id == User.id)
        .group_by(User.id)
        .order_by(User.created_at.desc())
    )

    search = (q or "").strip()
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
                User.phone.ilike(pattern),
            )
        )

    rows = db.execute(stmt).all()
    return AdminOwnerListResponse(
        total=total,
        items=[
            AdminOwnerSummaryDto(
                id=user.id,
                name=_display_name(user),
                email=user.email,
                phone=user.phone,
                facilityCount=int(facility_count or 0),
            )
            for user, facility_count in rows
        ],
    )


def get_owner_detail(db: Session, owner_id: UUID) -> AdminOwnerDetailResponse:
    user = db.scalar(
        select(User)
        .join(UserRole, (UserRole.user_id == User.id) & (UserRole.role_code == "OWNER"))
        .where(User.id == owner_id)
    )
    if user is None:
        raise AdminDirectoryError(404, "OWNER_NOT_FOUND", "Không tìm thấy chủ sân.")

    approved_row = db.execute(
        select(OwnerApplication, User.email)
        .outerjoin(User, User.id == OwnerApplication.reviewer_user_id)
        .where(
            OwnerApplication.applicant_user_id == owner_id,
            OwnerApplication.status == "APPROVED",
        )
        .order_by(OwnerApplication.reviewed_at.desc())
    ).first()

    initial_venue_id = approved_row[0].approved_venue_id if approved_row else None
    approved_by_email = approved_row[1] if approved_row else None
    approved_at = approved_row[0].reviewed_at if approved_row else None

    venue_rows = db.execute(
        select(
            Venue,
            func.count(Court.id)
            .filter(public_court_conditions(), public_venue_conditions())
            .label("active_courts"),
        )
        .outerjoin(Court, Court.venue_id == Venue.id)
        .where(Venue.owner_id == owner_id)
        .group_by(Venue.id)
        .order_by(Venue.created_at.asc())
    ).all()

    return AdminOwnerDetailResponse(
        id=user.id,
        name=_display_name(user),
        email=user.email,
        phone=user.phone,
        approvedByEmail=approved_by_email,
        approvedAt=approved_at,
        facilities=[
            AdminOwnerFacilityDto(
                id=venue.id,
                name=venue.name,
                address=venue.address,
                isInitial=(initial_venue_id is not None and venue.id == initial_venue_id),
                visible=int(active_courts or 0) > 0,
            )
            for venue, active_courts in venue_rows
        ],
    )


def list_users(db: Session, q: str | None = None) -> AdminUserListResponse:
    total = int(db.scalar(select(func.count(User.id))) or 0)

    stmt = select(User).order_by(User.created_at.desc())
    search = (q or "").strip()
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
                User.phone.ilike(pattern),
            )
        )

    users = db.scalars(stmt).all()
    user_ids = [u.id for u in users]
    roles_by_user: dict[UUID, list[str]] = {uid: [] for uid in user_ids}
    if user_ids:
        role_rows = db.execute(
            select(UserRole.user_id, UserRole.role_code).where(UserRole.user_id.in_(user_ids))
        ).all()
        for uid, role_code in role_rows:
            roles_by_user[uid].append(role_code)

    stats = customer_stats(db, user_ids, utc_now())
    return AdminUserListResponse(
        total=total,
        items=[
            AdminUserSummaryDto(
                id=user.id,
                name=_display_name(user),
                email=user.email,
                phone=user.phone,
                roles=sorted(roles_by_user.get(user.id, [])),
                isOwner="OWNER" in roles_by_user.get(user.id, []),
                bookingCount=stats.get(user.id, CustomerStats()).bookings,
            )
            for user in users
        ],
    )


def get_user_detail(db: Session, user_id: UUID) -> AdminUserDetailResponse:
    user = db.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise AdminDirectoryError(404, "USER_NOT_FOUND", "Không tìm thấy người dùng.")

    roles = sorted(db.scalars(select(UserRole.role_code).where(UserRole.user_id == user_id)).all())
    latest_app_status = db.scalar(
        select(OwnerApplication.status)
        .where(OwnerApplication.applicant_user_id == user_id)
        .order_by(OwnerApplication.submitted_at.desc())
    )

    stats = customer_stats(db, [user_id], utc_now()).get(user_id, CustomerStats())
    return AdminUserDetailResponse(
        id=user.id,
        name=_display_name(user),
        email=user.email,
        phone=user.phone,
        roles=roles,
        joinedAt=user.created_at,
        accountStatus=None,
        ownerApplicationStatus=latest_app_status,
        stats=AdminUserStatsDto(
            bookings=stats.bookings, hours=stats.hours, cancellations=stats.cancellations
        ),
        recentBookings=[
            AdminUserBookingDto(
                id=item.id, facilityName=item.venue, timeRange=item.time_range, status=item.status
            )
            for item in recent_bookings(db, user_id)
        ],
    )
