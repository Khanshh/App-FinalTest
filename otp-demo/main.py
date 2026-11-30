import asyncio
import hmac
import math
import os
import secrets
import smtplib
import ssl
import time
from dataclasses import dataclass
from email.message import EmailMessage
from http import HTTPStatus
from typing import Annotated

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints


TTL = 300
COOLDOWN = 60
LOCKOUT = 900
MAX_FAILURES = 5
SECRET = secrets.token_bytes(32)
app = FastAPI(title="Đăng nhập Gmail bằng OTP", version="0.1.0")


class EmailInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, str_to_lower=True)
    email: Annotated[str, StringConstraints(
        max_length=254, pattern=r"^[a-zA-Z0-9]+(\.[a-zA-Z0-9]+)*(\+[a-zA-Z0-9._-]+)?@gmail\.com$"
    )] = Field(examples=["ban@gmail.com"])


class VerifyInput(EmailInput):
    otp: str = Field(pattern=r"^[0-9]{6}$", examples=["012345"])


class Sent(BaseModel):
    expiresInSeconds: int = TTL
    resendAfterSeconds: int = COOLDOWN


class Login(BaseModel):
    email: str
    authenticated: bool = True


class Problem(BaseModel):
    type: str = "about:blank"
    title: str
    status: int
    detail: str


class Failure(Exception):
    def __init__(self, status: int, detail: str, retry: float = 0):
        self.status = status
        self.detail = detail
        self.retry = retry


@app.exception_handler(Failure)
async def failure_response(request: Request, exc: Failure):
    problem = Problem(title=HTTPStatus(exc.status).phrase, status=exc.status, detail=exc.detail)
    headers = {"Retry-After": str(math.ceil(exc.retry))} if exc.retry else {}
    return JSONResponse(problem.model_dump(), status_code=exc.status,
                        media_type="application/problem+json", headers=headers)


@app.exception_handler(RequestValidationError)
async def invalid_input(request: Request, exc: RequestValidationError):
    return await failure_response(request, Failure(422, "Kiểm tra địa chỉ @gmail.com và định dạng dữ liệu. OTP phải là chuỗi 6 chữ số."))


@dataclass
class Challenge:
    digest: bytes
    expires: float
    resend: float
    failures: int = 0
    locked_until: float = 0


challenges: dict[str, Challenge] = {}
sending: set[str] = set()


def mailbox(email: str) -> str:
    # Gmail delivers dotted addresses and +tags to the same personal mailbox.
    return email.split("@")[0].split("+")[0].replace(".", "") + "@gmail.com"


def state_for(email: str, now: float) -> Challenge | None:
    for key, state in list(challenges.items()):
        if now >= max(state.expires, state.locked_until):
            del challenges[key]
    state = challenges.get(email)
    if state and state.locked_until > now:
        raise Failure(429, "Đã nhập sai quá nhiều lần.", state.locked_until - now)
    if email in sending:
        raise Failure(429, "Đang gửi mã cho địa chỉ này.", 1)
    return state


def deliver(email: str, code: str):
    if os.environ.get("OTP_DELIVERY") == "console":
        print(f"[LOCAL ONLY] {email} OTP={code}", flush=True)
        return
    sender = os.environ.get("OTP_SMTP_USER")
    password = os.environ.get("OTP_SMTP_PASSWORD")
    if not sender or not password:
        raise Failure(503, "Chưa cấu hình Gmail gửi thư trên máy chạy API.")
    message = EmailMessage()
    message["From"] = sender
    message["To"] = email
    message["Subject"] = "Mã đăng nhập Shuttle"
    message.set_content(f"Mã đăng nhập của bạn là {code}. Mã có hiệu lực 5 phút.")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=15) as smtp:
        smtp.login(sender, password)
        smtp.send_message(message)


def digest(email: str, code: str) -> bytes:
    return hmac.digest(SECRET, f"{email}:{code}".encode(), "sha256")


def errors(*statuses):
    return {status: {"content": {"application/problem+json": {"schema": Problem.model_json_schema()}}}
            for status in statuses}


@app.post("/api/v1/auth/otp/request", summary="Gửi hoặc gửi lại OTP",
          responses=errors(422, 429, 503))
async def request_otp(body: EmailInput) -> Sent:
    key = mailbox(body.email)
    now = time.monotonic()
    state = state_for(key, now)
    if state and state.resend > now:
        raise Failure(429, "Vui lòng chờ trước khi gửi lại mã.", state.resend - now)
    sending.add(key)
    try:
        code = f"{secrets.randbelow(1_000_000):06d}"
        await asyncio.to_thread(deliver, body.email, code)
        now = time.monotonic()
        challenges[key] = Challenge(digest(key, code), now + TTL, now + COOLDOWN,
                                    state.failures if state else 0)
    except (OSError, smtplib.SMTPException) as exc:
        raise Failure(503, "Gửi email thất bại. Kiểm tra mạng và cấu hình Gmail gửi thư.") from exc
    finally:
        sending.discard(key)
    return Sent()


@app.post("/api/v1/auth/otp/verify", summary="Xác minh OTP để đăng nhập",
          responses=errors(401, 422, 429))
async def verify_otp(body: VerifyInput) -> Login:
    key = mailbox(body.email)
    now = time.monotonic()
    state = state_for(key, now)
    if state and hmac.compare_digest(state.digest, digest(key, body.otp)):
        state.digest = b""
        state.expires = state.resend
        state.failures = 0
        return Login(email=body.email)
    if state and state.digest:
        state.failures += 1
        if state.failures >= MAX_FAILURES:
            state.locked_until = now + LOCKOUT
            raise Failure(429, "Đã nhập sai 5 lần. Thử lại sau 15 phút.", LOCKOUT)
    raise Failure(401, "Mã không hợp lệ hoặc đã hết hiệu lực.")
