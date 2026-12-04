"""Email verification, password credentials and session issuance."""

import hashlib
import hmac
import math
import secrets
import smtplib
import ssl
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from uuid import UUID, uuid4

from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.identity.models import AuthSession, OtpChallenge, User, UserRole

TTL_SECONDS = 300
RESEND_SECONDS = 60
RESET_GRANT_SECONDS = 300
PASSWORD_SCHEME = "scrypt-v1"


class OtpUnavailable(Exception):
    pass


class ResendTooSoon(Exception):
    def __init__(self, seconds: int):
        self.seconds = seconds


class MailboxLocked(ResendTooSoon):
    pass


class InvalidOtp(Exception):
    pass


class InvalidCredentials(Exception):
    pass


class AccountExists(Exception):
    pass


class InvalidReset(Exception):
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


def gmail_mailbox(address: str) -> str:
    return address.partition("@")[0].partition("+")[0].replace(".", "") + "@gmail.com"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=2**15, r=8, p=1, dklen=32, maxmem=64 * 1024 * 1024
    )
    return f"{PASSWORD_SCHEME}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str | None) -> bool:
    if encoded is None:
        return False
    try:
        scheme, salt_hex, digest_hex = encoded.split("$")
        if scheme != PASSWORD_SCHEME:
            return False
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=2**15,
            r=8,
            p=1,
            dklen=len(expected),
            maxmem=64 * 1024 * 1024,
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, OverflowError):
        return False


def otp_verifier(key: bytes, challenge_id: UUID, code: str) -> bytes:
    return hmac.digest(key, challenge_id.bytes + code.encode("ascii"), "sha256")


def latest_challenge(db: Session, mailbox: str) -> OtpChallenge | None:
    challenge = db.scalar(
        select(OtpChallenge)
        .where(OtpChallenge.target_email == mailbox)
        .order_by(OtpChallenge.created_at.desc(), OtpChallenge.id.desc())
        .limit(1)
        .with_for_update()
    )
    if challenge and challenge.locked_until:
        remaining = (challenge.locked_until - utc_now()).total_seconds()
        if remaining > 0:
            raise MailboxLocked(math.ceil(remaining))
    return challenge


def send_email(settings: Settings, address: str, code: str) -> None:
    message = EmailMessage()
    message["From"] = settings.otp_smtp_user
    message["To"] = address
    message["Subject"] = "Mã xác minh Shuttle"
    message.set_content(f"Mã xác minh của bạn là {code}. Mã có hiệu lực 5 phút.")
    try:
        with smtplib.SMTP_SSL(
            "smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=15
        ) as smtp:
            smtp.login(settings.otp_smtp_user, settings.otp_smtp_password.get_secret_value())
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise OtpUnavailable from exc


def request_code(
    db: Session, settings: Settings, address: str, purpose: str, password_hash: str | None = None
) -> None:
    key = settings.otp_hmac_key.get_secret_value().encode()
    if (
        len(key) < 32
        or not settings.otp_smtp_user
        or not settings.otp_smtp_password.get_secret_value()
    ):
        raise OtpUnavailable
    mailbox = gmail_mailbox(address)
    with db.begin():
        locked = db.scalar(
            text("SELECT pg_try_advisory_xact_lock(hashtextextended(:mailbox, 0))"),
            {"mailbox": mailbox},
        )
        if not locked:
            raise ResendTooSoon(1)
        user = db.scalar(select(User).where(User.email == mailbox))
        if purpose == "register" and user is not None:
            raise AccountExists
        if purpose == "reset" and user is None:
            return
        previous = latest_challenge(db, mailbox)
        if previous:
            elapsed = (utc_now() - previous.created_at).total_seconds()
            if elapsed < RESEND_SECONDS:
                raise ResendTooSoon(math.ceil(RESEND_SECONDS - elapsed))
        if purpose == "reset":
            db.execute(
                update(OtpChallenge)
                .where(
                    OtpChallenge.target_email == mailbox,
                    OtpChallenge.reset_token_hash.is_not(None),
                )
                .values(reset_token_hash=None, reset_expires_at=None)
            )
        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge_id = uuid4()
        now = utc_now()
        challenge = OtpChallenge(
            id=challenge_id,
            target_email=mailbox,
            purpose=purpose,
            verifier=otp_verifier(key, challenge_id, code),
            pending_password_hash=password_hash,
            created_at=now,
            expires_at=now + timedelta(seconds=TTL_SECONDS),
            attempt_count=previous.attempt_count
            if previous and previous.consumed_at is None
            else 0,
        )
        db.add(challenge)
        db.flush()
        send_email(settings, address, code)
        sent_at = utc_now()
        challenge.created_at = sent_at
        challenge.expires_at = sent_at + timedelta(seconds=TTL_SECONDS)
        if previous and previous.consumed_at is None:
            previous.consumed_at = sent_at


def _check_code(challenge: OtpChallenge | None, purpose: str, code: str, key: bytes) -> bool:
    now = utc_now()
    if (
        challenge is None
        or challenge.purpose != purpose
        or challenge.consumed_at is not None
        or challenge.expires_at <= now
    ):
        raise InvalidOtp
    if hmac.compare_digest(otp_verifier(key, challenge.id, code), challenge.verifier):
        return True
    challenge.attempt_count += 1
    if challenge.attempt_count >= 5:
        challenge.locked_until = now + timedelta(minutes=15)
        challenge.consumed_at = now
    return False


def _new_session(db: Session, user: User, now: datetime) -> LoginSession:
    login = LoginSession(
        user.id,
        user.email,
        secrets.token_urlsafe(32),
        secrets.token_urlsafe(48),
        now + timedelta(minutes=15),
        now + timedelta(days=7),
    )
    db.add(
        AuthSession(
            user_id=user.id,
            created_at=now,
            access_token_hash=hashlib.sha256(login.access_token.encode()).digest(),
            refresh_token_hash=hashlib.sha256(login.refresh_token.encode()).digest(),
            access_expires_at=login.access_expires_at,
            expires_at=login.refresh_expires_at,
        )
    )
    return login


def verify_registration(db: Session, settings: Settings, address: str, code: str) -> LoginSession:
    key = settings.otp_hmac_key.get_secret_value().encode()
    if len(key) < 32:
        raise OtpUnavailable
    mailbox = gmail_mailbox(address)
    locked = False
    with db.begin():
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:mailbox, 0))"),
            {"mailbox": mailbox},
        )
        challenge = latest_challenge(db, mailbox)
        if _check_code(challenge, "register", code, key):
            if db.scalar(select(User.id).where(User.email == mailbox)) is not None:
                raise AccountExists
            if challenge.pending_password_hash is None:
                raise InvalidOtp
            user = User(id=uuid4(), email=mailbox, password_hash=challenge.pending_password_hash)
            db.add(user)
            db.flush()
            db.add(UserRole(user_id=user.id, role_code="CUSTOMER"))
            challenge.consumed_at = utc_now()
            challenge.user_id = user.id
            return _new_session(db, user, challenge.consumed_at)
        locked = challenge.locked_until is not None
    if locked:
        raise MailboxLocked(900)
    raise InvalidOtp


def login_with_password(db: Session, address: str, password: str) -> LoginSession:
    mailbox = gmail_mailbox(address)
    with db.begin():
        user = db.scalar(select(User).where(User.email == mailbox))
        if user is None or not verify_password(password, user.password_hash):
            raise InvalidCredentials
        return _new_session(db, user, utc_now())


def verify_reset_code(db: Session, settings: Settings, address: str, code: str) -> str:
    key = settings.otp_hmac_key.get_secret_value().encode()
    if len(key) < 32:
        raise OtpUnavailable
    mailbox = gmail_mailbox(address)
    locked = False
    with db.begin():
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:mailbox, 0))"),
            {"mailbox": mailbox},
        )
        challenge = latest_challenge(db, mailbox)
        if _check_code(challenge, "reset", code, key):
            user = db.scalar(select(User).where(User.email == mailbox))
            if user is None:
                raise InvalidOtp
            token = secrets.token_urlsafe(48)
            now = utc_now()
            challenge.consumed_at = now
            challenge.user_id = user.id
            challenge.reset_token_hash = hashlib.sha256(token.encode()).digest()
            challenge.reset_expires_at = now + timedelta(seconds=RESET_GRANT_SECONDS)
            return token
        locked = challenge.locked_until is not None
    if locked:
        raise MailboxLocked(900)
    raise InvalidOtp


def complete_password_reset(db: Session, token: str, password: str) -> None:
    digest = hashlib.sha256(token.encode()).digest()
    with db.begin():
        challenge = db.scalar(
            select(OtpChallenge).where(OtpChallenge.reset_token_hash == digest).with_for_update()
        )
        if (
            challenge is None
            or challenge.reset_expires_at is None
            or challenge.reset_expires_at <= utc_now()
        ):
            raise InvalidReset
        user = db.get(User, challenge.user_id)
        if user is None:
            raise InvalidReset
        user.password_hash = hash_password(password)
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=utc_now())
        )
        db.execute(
            update(OtpChallenge)
            .where(
                OtpChallenge.target_email == user.email,
                OtpChallenge.reset_token_hash.is_not(None),
            )
            .values(reset_token_hash=None, reset_expires_at=None)
        )
