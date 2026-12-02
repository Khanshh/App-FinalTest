from datetime import datetime
from http import HTTPStatus
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.identity.otp import (
    RESEND_SECONDS,
    TTL_SECONDS,
    InvalidOtp,
    LoginSession,
    MailboxLocked,
    OtpUnavailable,
    ResendTooSoon,
    request_login_code,
    verify_login_code,
)

router = APIRouter(prefix="/auth/otp")


class OtpRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(
        max_length=254, pattern=r"^[a-z0-9]+(\.[a-z0-9]+)*(\+[a-z0-9._-]+)?@gmail\.com$"
    )

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value


class OtpSent(BaseModel):
    expiresInSeconds: int = TTL_SECONDS
    resendAfterSeconds: int = RESEND_SECONDS


class VerifyRequest(OtpRequest):
    otp: str = Field(pattern=r"^[0-9]{6}$")


class LoginResponse(BaseModel):
    userId: UUID
    email: str
    accessToken: str
    refreshToken: str
    tokenType: str = "Bearer"
    accessTokenExpiresAt: datetime
    refreshTokenExpiresAt: datetime

    @classmethod
    def from_session(cls, login: LoginSession):
        return cls(
            userId=login.user_id,
            email=login.email,
            accessToken=login.access_token,
            refreshToken=login.refresh_token,
            accessTokenExpiresAt=login.access_expires_at,
            refreshTokenExpiresAt=login.refresh_expires_at,
        )


def problem(status: int, code: str, detail: str, retry: int | None = None) -> JSONResponse:
    headers = {"Cache-Control": "no-store"}
    if retry is not None:
        headers["Retry-After"] = str(retry)
    return JSONResponse(
        status_code=status,
        media_type="application/problem+json",
        headers=headers,
        content={
            "type": "about:blank",
            "title": HTTPStatus(status).phrase,
            "status": status,
            "code": code,
            "detail": detail,
        },
    )


def locked_response(exc: MailboxLocked) -> JSONResponse:
    return problem(429, "OTP_LOCKED", "Đã nhập sai 5 lần. Vui lòng thử lại sau.", exc.seconds)


@router.post("/request", response_model=OtpSent)
def request_otp(
    body: OtpRequest,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> OtpSent | JSONResponse:
    try:
        request_login_code(db, settings, body.email)
    except MailboxLocked as exc:
        return locked_response(exc)
    except ResendTooSoon as exc:
        return problem(429, "OTP_RESEND_WAIT", "Vui lòng chờ trước khi gửi lại mã.", exc.seconds)
    except (OtpUnavailable, SQLAlchemyError):
        return problem(503, "OTP_UNAVAILABLE", "Tạm thời chưa thể gửi mã đăng nhập.")
    return OtpSent()


@router.post("/verify", response_model=LoginResponse)
def verify_otp(
    body: VerifyRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> LoginResponse | JSONResponse:
    try:
        login = verify_login_code(db, settings, body.email, body.otp)
    except MailboxLocked as exc:
        return locked_response(exc)
    except InvalidOtp:
        return problem(401, "OTP_INVALID", "Mã không hợp lệ hoặc đã hết hiệu lực.")
    except (OtpUnavailable, SQLAlchemyError):
        return problem(503, "OTP_UNAVAILABLE", "Tạm thời chưa thể xác minh mã đăng nhập.")
    response.headers["Cache-Control"] = "no-store"
    return LoginResponse.from_session(login)
