import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.identity.models import AuthSession as AuthSessionModel, User


class InvalidSession(Exception):
    pass


@dataclass
class LoginSession:
    user_id: UUID
    email: str
    access_token: str
    refresh_token: str
    access_expires_at: datetime
    refresh_expires_at: datetime


def utc_now() -> datetime:
    return datetime.now(UTC)


def refresh_session(db: Session, token: str) -> LoginSession:
    with db.begin():
        session = db.scalar(
            select(AuthSessionModel)
            .where(AuthSessionModel.refresh_token_hash == hashlib.sha256(token.encode()).digest())
            .with_for_update()
        )
        now = utc_now()
        if session is None or session.revoked_at is not None or session.expires_at <= now:
            raise InvalidSession
        user = db.get(User, session.user_id)
        access = secrets.token_urlsafe(32)
        session.access_token_hash = hashlib.sha256(access.encode()).digest()
        session.access_expires_at = min(now + timedelta(minutes=15), session.expires_at)
        return LoginSession(
            user.id, user.email, access, token, session.access_expires_at, session.expires_at
        )


def revoke_session(db: Session, token: str) -> None:
    with db.begin():
        session = db.scalar(
            select(AuthSessionModel)
            .where(AuthSessionModel.refresh_token_hash == hashlib.sha256(token.encode()).digest())
            .with_for_update()
        )
        if session is not None and session.revoked_at is None:
            session.revoked_at = utc_now()


def current_user(db: Session, access: str) -> User:
    now = utc_now()
    user = db.scalar(
        select(User)
        .join(AuthSessionModel)
        .where(
            AuthSessionModel.access_token_hash == hashlib.sha256(access.encode()).digest(),
            AuthSessionModel.revoked_at.is_(None),
            AuthSessionModel.expires_at > now,
            AuthSessionModel.access_expires_at > now,
        )
    )
    if user is None:
        raise InvalidSession
    return user
