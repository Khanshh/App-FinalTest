import hmac
import math
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from uuid import UUID, uuid4

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.identity.models import OtpChallenge

TTL_SECONDS = 300
RESEND_SECONDS = 60


class OtpUnavailable(Exception):
    pass


class ResendTooSoon(Exception):
    def __init__(self, seconds: int):
        self.seconds = seconds


def utc_now() -> datetime:
    return datetime.now(UTC)


def otp_verifier(key: bytes, challenge_id: UUID, code: str) -> bytes:
    return hmac.digest(key, challenge_id.bytes + code.encode("ascii"), "sha256")


def send_email(settings: Settings, address: str, code: str) -> None:
    message = EmailMessage()
    message["From"] = settings.otp_smtp_user
    message["To"] = address
    message["Subject"] = "Mã đăng nhập Shuttle"
    message.set_content(f"Mã đăng nhập của bạn là {code}. Mã có hiệu lực 5 phút.")
    try:
        with smtplib.SMTP_SSL(
            "smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=15
        ) as smtp:
            smtp.login(settings.otp_smtp_user, settings.otp_smtp_password.get_secret_value())
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise OtpUnavailable from exc


def request_login_code(db: Session, settings: Settings, address: str) -> None:
    key = settings.otp_hmac_key.get_secret_value().encode()
    if (
        len(key) < 32
        or not settings.otp_smtp_user
        or not settings.otp_smtp_password.get_secret_value()
    ):
        raise OtpUnavailable

    # Gmail aliases share the same inbox, cooldown and attempt counter.
    mailbox = address.partition("@")[0].partition("+")[0].replace(".", "") + "@gmail.com"
    with db.begin():
        # Also serialize simultaneous first requests, when there is no row to lock.
        locked = db.scalar(
            text("SELECT pg_try_advisory_xact_lock(hashtextextended(:mailbox, 0))"),
            {"mailbox": mailbox},
        )
        if not locked:
            raise ResendTooSoon(1)
        previous = db.scalar(
            select(OtpChallenge)
            .where(OtpChallenge.target_email == mailbox, OtpChallenge.purpose == "login")
            .order_by(OtpChallenge.created_at.desc())
            .limit(1)
            .with_for_update()
        )
        if previous:
            elapsed = (utc_now() - previous.created_at).total_seconds()
            if elapsed < RESEND_SECONDS:
                raise ResendTooSoon(math.ceil(RESEND_SECONDS - elapsed))

        code = f"{secrets.randbelow(1_000_000):06d}"
        while previous and hmac.compare_digest(
            otp_verifier(key, previous.id, code), previous.verifier
        ):
            code = f"{secrets.randbelow(1_000_000):06d}"
        challenge_id = uuid4()
        now = utc_now()
        challenge = OtpChallenge(
            id=challenge_id,
            target_email=mailbox,
            purpose="login",
            verifier=otp_verifier(key, challenge_id, code),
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
