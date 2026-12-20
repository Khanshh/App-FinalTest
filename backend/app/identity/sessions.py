import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.identity.models import AuthSession, User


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
            select(AuthSession)
            .where(AuthSession.refresh_token_hash == hashlib.sha256(token.encode()).digest())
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
            select(AuthSession)
            .where(AuthSession.refresh_token_hash == hashlib.sha256(token.encode()).digest())
            .with_for_update()
        )
        if session is not None and session.revoked_at is None:
            session.revoked_at = utc_now()


def active_session_ids(db: Session, user_id: UUID) -> list[UUID]:
    # A background delivery needs a live login, even after the short access token expires.
    return list(
        db.scalars(
            select(AuthSession.id).where(
                AuthSession.user_id == user_id,
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > utc_now(),
            )
        )
    )


def _valid_access(access: str):
    now = utc_now()
    return (
        AuthSession.access_token_hash == hashlib.sha256(access.encode()).digest(),
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at > now,
        AuthSession.access_expires_at > now,
    )


def current_session(db: Session, access: str) -> AuthSession:
    session = db.scalar(select(AuthSession).where(*_valid_access(access)))
    if session is None:
        raise InvalidSession
    return session


def current_user(db: Session, access: str) -> User:
    user = db.scalar(select(User).join(AuthSession).where(*_valid_access(access)))
    if user is None:
        raise InvalidSession
    return user
