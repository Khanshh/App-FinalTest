import hashlib
import secrets
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.session import Database, SessionResponse
from app.chat.models import Conversation, ConversationMember
from app.core.config import Settings, get_settings
from app.core.problems import ApiProblem
from app.identity.models import AuthSession, Role, User, UserRole
from app.identity.sessions import LoginSession, utc_now
from app.venue.models import Venue

router = APIRouter(prefix="/auth/dev")
SettingsDependency = Annotated[Settings, Depends(get_settings)]


class DevelopmentSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["CUSTOMER", "OWNER"]


def _get_or_create_user(db: Session, email: str, full_name: str, role_code: str) -> User:
    user = db.scalar(select(User).where(User.email == email).with_for_update())
    if user is None:
        user = User(email=email, full_name=full_name)
        db.add(user)
        db.flush()

    role = db.get(Role, role_code)
    if role is None:
        db.add(Role(code=role_code))
        db.flush()
    if db.get(UserRole, (user.id, role_code)) is None:
        db.add(UserRole(user_id=user.id, role_code=role_code))
        db.flush()
    return user


def _ensure_demo_conversation(db: Session) -> User:
    owner = _get_or_create_user(
        db, "chat.owner@local.test", "Chủ sân thử nghiệm", "OWNER"
    )
    customer = _get_or_create_user(
        db, "chat.customer@local.test", "Khách thử nghiệm", "CUSTOMER"
    )

    venue = db.scalar(
        select(Venue)
        .where(Venue.owner_id == owner.id, Venue.name == "Sân thử nghiệm")
        .with_for_update()
    )
    if venue is None:
        venue = Venue(owner_id=owner.id, name="Sân thử nghiệm")
        db.add(venue)
        db.flush()

    conversation = db.scalar(
        select(Conversation)
        .where(
            Conversation.kind == "VENUE",
            Conversation.venue_id == venue.id,
            Conversation.customer_id == customer.id,
        )
        .with_for_update()
    )
    if conversation is None:
        conversation = Conversation(
            kind="VENUE",
            venue_id=venue.id,
            customer_id=customer.id,
            created_by=customer.id,
        )
        db.add(conversation)
        db.flush()

    for user, member_kind in ((customer, "CUSTOMER"), (owner, "OWNER")):
        if db.get(ConversationMember, (conversation.id, user.id)) is None:
            db.add(
                ConversationMember(
                    conversation_id=conversation.id,
                    user_id=user.id,
                    member_kind=member_kind,
                )
            )
    db.flush()
    return customer


@router.post("/session", response_model=SessionResponse)
def development_session(
    body: DevelopmentSessionRequest,
    db: Database,
    settings: SettingsDependency,
) -> SessionResponse:
    if settings.app_env != "local":
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy tài nguyên.")

    try:
        db.commit()
        with db.begin():
            customer = _ensure_demo_conversation(db)
            user = customer
            if body.role == "OWNER":
                user = db.scalar(
                    select(User)
                    .where(User.email == "chat.owner@local.test")
                    .with_for_update()
                )

            now = utc_now()
            access_token = secrets.token_urlsafe(32)
            refresh_token = secrets.token_urlsafe(48)
            access_expires_at = now + timedelta(minutes=15)
            refresh_expires_at = now + timedelta(days=30)
            db.add(
                AuthSession(
                    user_id=user.id,
                    access_token_hash=hashlib.sha256(access_token.encode()).digest(),
                    refresh_token_hash=hashlib.sha256(refresh_token.encode()).digest(),
                    access_expires_at=access_expires_at,
                    expires_at=refresh_expires_at,
                )
            )
            db.flush()
            session = LoginSession(
                user_id=user.id,
                email=user.email,
                access_token=access_token,
                refresh_token=refresh_token,
                access_expires_at=access_expires_at,
                refresh_expires_at=refresh_expires_at,
            )
            return SessionResponse.from_session(session)
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể tạo phiên xem trước.") from None
