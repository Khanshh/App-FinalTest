from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.account.models import OwnerPaymentQr, OwnerPromotion, SupportTicket, UserProfile
from app.account.schemas import (
    AccountOverviewDto,
    AccountStatsDto,
    CustomerPromotionDto,
    OwnerPromotionCreateRequest,
    OwnerPromotionDto,
    OwnerPromotionListDto,
    OwnerPromotionUpdateRequest,
    OwnerQrDto,
    OwnerQrUpsertRequest,
    ProfileDto,
    ProfileUpdateRequest,
    SupportTicketCreateRequest,
    SupportTicketDto,
)
from app.booking.statistics import CustomerStats, customer_stats, owner_totals
from app.identity.models import User, UserRole
from app.identity.otp import utc_now
from app.media.service import validate_owned_image_url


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
        avatarUrl=profile.avatar_url if profile else None,
        dateOfBirth=profile.date_of_birth if profile else None,
        area=profile.area if profile else None,
        gender=profile.gender if profile else None,  # type: ignore[arg-type]
        roles=roles,
        isOwner="OWNER" in roles,
    )


def _to_qr_dto(qr: OwnerPaymentQr) -> OwnerQrDto:
    return OwnerQrDto(
        id=qr.id,
        bankName=qr.bank_name,
        accountNumber=qr.account_number,
        accountHolder=qr.account_holder,
        qrImageUrl=qr.qr_image_url,
        isDefault=qr.is_default,
        updatedAt=qr.updated_at,
    )


def _to_promotion_dto(promo: OwnerPromotion) -> OwnerPromotionDto:
    return OwnerPromotionDto(
        id=promo.id,
        title=promo.title,
        description=promo.description,
        discountType=promo.discount_type,  # type: ignore[arg-type]
        discountValue=str(promo.discount_value),
        minOrderVnd=str(promo.min_order_vnd),
        venueName=promo.venue_name,
        courtScope=promo.court_scope,
        timeWindow=promo.time_window,
        totalQuantity=promo.total_quantity,
        usedCount=promo.used_count,
        perCustomerLimit=promo.per_customer_limit,
        startDate=promo.start_date,
        endDate=promo.end_date,
        status=promo.status,  # type: ignore[arg-type]
        updatedAt=promo.updated_at,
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


def get_profile(db: Session, user: User) -> ProfileDto:
    roles = get_user_roles(db, user.id)
    profile = db.get(UserProfile, user.id)
    return _to_profile_dto(user, profile, roles)


def get_account_overview(db: Session, user: User) -> AccountOverviewDto:
    profile = get_profile(db, user)
    has_default_qr = False
    active_promotions = 0
    if profile.isOwner:
        qrs = db.scalars(
            select(OwnerPaymentQr).where(
                OwnerPaymentQr.owner_id == user.id, OwnerPaymentQr.is_default.is_(True)
            )
        ).all()
        has_default_qr = len(qrs) > 0
        promos = db.scalars(
            select(OwnerPromotion).where(
                OwnerPromotion.owner_id == user.id, OwnerPromotion.status == "ACTIVE"
            )
        ).all()
        active_promotions = len(promos)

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
        hasDefaultQr=has_default_qr,
        activePromotionsCount=active_promotions,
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
            validate_owned_image_url(db, user.id, body.avatarUrl)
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


def list_owner_qrs(db: Session, user: User) -> list[OwnerQrDto]:
    require_owner(db, user)
    rows = db.scalars(
        select(OwnerPaymentQr)
        .where(OwnerPaymentQr.owner_id == user.id)
        .order_by(OwnerPaymentQr.is_default.desc(), OwnerPaymentQr.updated_at.desc())
    ).all()
    return [_to_qr_dto(row) for row in rows]


def upsert_owner_qr(db: Session, user: User, body: OwnerQrUpsertRequest) -> OwnerQrDto:
    try:
        require_owner(db, user)
        validate_owned_image_url(db, user.id, body.qrImageUrl)
        owner_id = user.id
        # Serialize changes to the default QR for this owner, including new records.
        db.execute(select(User.id).where(User.id == owner_id).with_for_update())
        now = utc_now()
        qr = None
        if body.id is not None:
            qr = db.scalar(
                select(OwnerPaymentQr).where(
                    OwnerPaymentQr.id == body.id, OwnerPaymentQr.owner_id == owner_id
                )
            )
            if qr is None:
                raise ResourceNotFoundError

        # Mỗi chủ sân chỉ giữ một mã QR mặc định tại một thời điểm
        if body.isDefault:
            existing_defaults = db.scalars(
                select(OwnerPaymentQr).where(
                    OwnerPaymentQr.owner_id == owner_id, OwnerPaymentQr.is_default.is_(True)
                )
            ).all()
            for item in existing_defaults:
                item.is_default = False

        if qr is not None:
            qr.bank_name = body.bankName
            qr.account_number = body.accountNumber
            qr.account_holder = body.accountHolder
            qr.qr_image_url = body.qrImageUrl
            qr.is_default = body.isDefault
            qr.updated_at = now
        else:
            qr = OwnerPaymentQr(
                owner_id=owner_id,
                bank_name=body.bankName,
                account_number=body.accountNumber,
                account_holder=body.accountHolder,
                qr_image_url=body.qrImageUrl,
                is_default=body.isDefault,
                created_at=now,
                updated_at=now,
            )
            db.add(qr)
        db.flush()
        dto = _to_qr_dto(qr)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def list_customer_promotions(db: Session) -> list[CustomerPromotionDto]:
    rows = db.scalars(
        select(OwnerPromotion)
        .where(OwnerPromotion.status.in_(("ACTIVE", "UPCOMING", "ENDED")))
        .order_by(OwnerPromotion.updated_at.desc(), OwnerPromotion.id)
    )
    return [
        CustomerPromotionDto(
            **_to_promotion_dto(row).model_dump(
                exclude={"usedCount", "totalQuantity", "updatedAt"}
            ),
            remaining=max(0, row.total_quantity - row.used_count),
        )
        for row in rows
    ]


def list_owner_promotions(
    db: Session, user: User, status: str | None = None
) -> OwnerPromotionListDto:
    require_owner(db, user)
    query = select(OwnerPromotion).where(OwnerPromotion.owner_id == user.id)
    if status is not None:
        query = query.where(OwnerPromotion.status == status)
    rows = db.scalars(query.order_by(OwnerPromotion.updated_at.desc(), OwnerPromotion.id)).all()

    all_rows = db.scalars(select(OwnerPromotion).where(OwnerPromotion.owner_id == user.id)).all()
    total_used = sum(item.used_count for item in all_rows)
    active_count = sum(1 for item in all_rows if item.status == "ACTIVE")
    total_discount = sum(
        item.used_count * (item.discount_value if item.discount_type == "FIXED" else 0)
        for item in all_rows
    )
    return OwnerPromotionListDto(
        items=[_to_promotion_dto(row) for row in rows],
        totalUsed=total_used,
        activeCount=active_count,
        totalDiscountVnd=str(total_discount),
    )


def create_owner_promotion(
    db: Session, user: User, body: OwnerPromotionCreateRequest
) -> OwnerPromotionDto:
    require_owner(db, user)
    now = utc_now()
    try:
        promo = OwnerPromotion(
            owner_id=user.id,
            title=body.title,
            description=body.description,
            discount_type=body.discountType,
            discount_value=int(body.discountValue),
            min_order_vnd=int(body.minOrderVnd),
            venue_name=body.venueName,
            court_scope=body.courtScope,
            time_window=body.timeWindow,
            total_quantity=body.totalQuantity,
            used_count=0,
            per_customer_limit=body.perCustomerLimit,
            start_date=body.startDate,
            end_date=body.endDate,
            status=body.status,
            created_at=now,
            updated_at=now,
        )
        db.add(promo)
        db.flush()
        dto = _to_promotion_dto(promo)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def update_owner_promotion(
    db: Session, user: User, promotion_id: UUID, body: OwnerPromotionUpdateRequest
) -> OwnerPromotionDto:
    require_owner(db, user)
    fields = body.model_fields_set
    if not fields:
        raise ValidationRuleError("Cần cung cấp ít nhất một trường để cập nhật ưu đãi.")

    now = utc_now()
    try:
        promo = db.get(OwnerPromotion, promotion_id)
        if promo is None or promo.owner_id != user.id:
            raise ResourceNotFoundError

        next_type = (
            body.discountType
            if "discountType" in fields and body.discountType
            else promo.discount_type
        )
        next_value = (
            int(body.discountValue)
            if "discountValue" in fields and body.discountValue is not None
            else promo.discount_value
        )
        if next_value <= 0:
            raise ValidationRuleError("Mức giảm giá phải lớn hơn 0.")
        if next_type == "PERCENT" and next_value > 100:
            raise ValidationRuleError("Mức giảm theo phần trăm không vượt quá 100%.")

        next_start = (
            body.startDate if "startDate" in fields and body.startDate else promo.start_date
        )
        next_end = body.endDate if "endDate" in fields and body.endDate else promo.end_date
        if next_end < next_start:
            raise ValidationRuleError("Ngày kết thúc không được trước ngày bắt đầu.")

        if "title" in fields and body.title is not None:
            promo.title = body.title.strip()
        if "description" in fields:
            promo.description = body.description
        promo.discount_type = next_type
        promo.discount_value = next_value
        if "minOrderVnd" in fields and body.minOrderVnd is not None:
            promo.min_order_vnd = int(body.minOrderVnd)
        if "venueName" in fields and body.venueName is not None:
            promo.venue_name = body.venueName.strip()
        if "courtScope" in fields and body.courtScope is not None:
            promo.court_scope = body.courtScope.strip()
        if "timeWindow" in fields and body.timeWindow is not None:
            promo.time_window = body.timeWindow.strip()
        if "totalQuantity" in fields and body.totalQuantity is not None:
            promo.total_quantity = body.totalQuantity
        if "perCustomerLimit" in fields and body.perCustomerLimit is not None:
            promo.per_customer_limit = body.perCustomerLimit
        promo.start_date = next_start
        promo.end_date = next_end
        if "status" in fields and body.status is not None:
            promo.status = body.status
        promo.updated_at = now
        db.flush()
        dto = _to_promotion_dto(promo)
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
