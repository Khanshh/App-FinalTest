from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.account.models import SupportTicket, UserProfile
from app.account.schemas import (
    AccountOverviewDto,
    AccountStatsDto,
    ProfileDto,
    ProfileUpdateRequest,
    SupportTicketCreateRequest,
    SupportTicketDto,
)
from app.booking.statistics import CustomerStats, customer_stats, owner_totals
from app.identity.models import User, UserRole
from app.identity.otp import utc_now
from app.media.images import image_id, require_images


class ForbiddenError(Exception):
    pass


class ResourceNotFoundError(Exception):
    pass


class ValidationRuleError(Exception):
    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


def get_user_roles(db: Session, user_id: UUID) -> list[str]:
    rows = db.scalars(select(UserRole.role_code).where(UserRole.user_id == user_id)).all()
    return sorted(rows) if rows else ["CUSTOMER"]


def require_owner(db: Session, user: User) -> None:
    # Kiểm tra quyền OWNER trực tiếp từ DB thay vì tin dữ liệu từ client
    roles = get_user_roles(db, user.id)
    if "OWNER" not in roles:
        raise ForbiddenError


def _to_profile_dto(user: User, profile: UserProfile | None, roles: list[str]) -> ProfileDto:
    return ProfileDto(
        userId=user.id,
        email=user.email,
        fullName=user.full_name,
        phone=user.phone,
        avatarUrl=profile.avatar_url if profile and image_id(profile.avatar_url) else None,
        dateOfBirth=profile.date_of_birth if profile else None,
        area=profile.area if profile else None,
        gender=profile.gender if profile else None,  # type: ignore[arg-type]
        roles=roles,
        isOwner="OWNER" in roles,
    )


def _to_ticket_dto(ticket: SupportTicket) -> SupportTicketDto:
    return SupportTicketDto(
        id=ticket.id,
        category=ticket.category,  # type: ignore[arg-type]
        subject=ticket.subject,
        message=ticket.message,
        contactPhone=ticket.contact_phone,
        status=ticket.status,
        createdAt=ticket.created_at,
    )


def profile_avatars():
    """Current avatar references for callers that already scope profile access."""
    return select(UserProfile.user_id, UserProfile.avatar_url).subquery()


def get_profile(db: Session, user: User) -> ProfileDto:
    roles = get_user_roles(db, user.id)
    profile = db.get(UserProfile, user.id)
    return _to_profile_dto(user, profile, roles)


def get_account_overview(db: Session, user: User) -> AccountOverviewDto:
    profile = get_profile(db, user)
    customer = customer_stats(db, [user.id], utc_now()).get(user.id, CustomerStats())
    bookings, revenue = owner_totals(db, user.id) if profile.isOwner else (0, 0)
    stats = AccountStatsDto(
        bookingsCount=customer.bookings,
        playHours=customer.hours,
        favoriteVenues=None,
        ownerBookingsCount=bookings,
        ownerRevenueVnd=str(revenue),
        occupancyPercent=None,
    )
    return AccountOverviewDto(
        profile=profile,
        stats=stats,
    )


def update_profile(db: Session, user: User, body: ProfileUpdateRequest) -> ProfileDto:
    fields = body.model_fields_set
    if not fields:
        raise ValidationRuleError("Cần cung cấp ít nhất một trường để cập nhật.")

    now = utc_now()
    try:
        db_user = db.get(User, user.id, with_for_update=True)
        if db_user is None:
            raise ResourceNotFoundError
        profile = db.get(UserProfile, user.id)
        if profile is None:
            profile = UserProfile(user_id=user.id, updated_at=now)
            db.add(profile)

        if "fullName" in fields:
            db_user.full_name = body.fullName
        if "phone" in fields:
            db_user.phone = body.phone
        if "avatarUrl" in fields:
            if body.avatarUrl:
                require_images(db, user.id, [body.avatarUrl], "avatar")
            profile.avatar_url = body.avatarUrl
        if "dateOfBirth" in fields:
            profile.date_of_birth = body.dateOfBirth
        if "area" in fields:
            profile.area = body.area
        if "gender" in fields:
            profile.gender = body.gender

        db_user.updated_at = now
        profile.updated_at = now
        db.flush()
        roles = get_user_roles(db, user.id)
        dto = _to_profile_dto(db_user, profile, roles)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def create_support_ticket(
    db: Session, user: User | None, body: SupportTicketCreateRequest
) -> SupportTicketDto:
    now = utc_now()
    try:
        ticket = SupportTicket(
            user_id=user.id if user else None,
            category=body.category,
            subject=body.subject,
            message=body.message,
            contact_phone=body.contactPhone or (user.phone if user else None),
            status="RECEIVED",
            created_at=now,
        )
        db.add(ticket)
        db.flush()
        dto = _to_ticket_dto(ticket)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def list_support_tickets(db: Session, user: User) -> list[SupportTicketDto]:
    rows = db.scalars(
        select(SupportTicket)
        .where(SupportTicket.user_id == user.id)
        .order_by(SupportTicket.created_at.desc())
    ).all()
    return [_to_ticket_dto(row) for row in rows]
