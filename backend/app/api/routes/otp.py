"""Registration verification, password login and password recovery endpoints."""

from datetime import datetime
from http import HTTPStatus
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.identity.otp import (
    RESEND_SECONDS,
    RESET_GRANT_SECONDS,
    TTL_SECONDS,
    AccountExists,
    InvalidCredentials,
    InvalidOtp,
    InvalidReset,
    MailboxLocked,
    OtpUnavailable,
    ResendTooSoon,
    complete_password_reset,
    hash_password,
    login_with_password,
    request_code,
    verify_registration,
    verify_reset_code,
)
from app.identity.sessions import LoginSession

router = APIRouter(prefix="/auth")
Database = Annotated[Session, Depends(get_db)]
Configuration = Annotated[Settings, Depends(get_settings)]


class EmailRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(
        max_length=254, pattern=r"^[a-z0-9]+(\.[a-z0-9]+)*(\+[a-z0-9._-]+)?@gmail\.com$"
    )

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value


class PasswordRequest(EmailRequest):
    password: SecretStr = Field(min_length=8)


class RegistrationRequest(PasswordRequest):
    pass


class LoginRequest(EmailRequest):
    password: SecretStr = Field(min_length=1)


class VerifyRequest(EmailRequest):
    otp: str = Field(pattern=r"^[0-9]{6}$")


class ResetCompleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    resetToken: SecretStr = Field(min_length=1, max_length=256)
    newPassword: SecretStr = Field(min_length=8)


class OtpSent(BaseModel):
    expiresInSeconds: int = TTL_SECONDS
    resendAfterSeconds: int = RESEND_SECONDS


class ResetVerified(BaseModel):
    resetToken: str
    expiresInSeconds: int = RESET_GRANT_SECONDS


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


class AuthProblem(BaseModel):
    type: str = "about:blank"
    title: str
    status: int
    code: str
    detail: str


def error_responses(*statuses: int) -> dict:
    descriptions = {
        401: "Thông tin xác thực, OTP hoặc quyền đặt lại mật khẩu không hợp lệ/hết hạn.",
        409: (
            "ACCOUNT_EXISTS: Gmail đã có tài khoản. Dùng /auth/login nếu đã có mật khẩu; "
            "dùng /auth/password/forgot/request để đặt mật khẩu cho tài khoản OTP cũ."
        ),
        429: "OTP_RESEND_WAIT hoặc OTP_LOCKED. Chờ số giây trong header Retry-After.",
        503: "Dịch vụ email hoặc database tạm thời không khả dụng.",
    }
    return {
        status: {
            "description": descriptions[status],
            "content": {"application/problem+json": {"schema": AuthProblem.model_json_schema()}},
        }
        for status in statuses
    }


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


def otp_error(exc: Exception) -> JSONResponse:
    if isinstance(exc, MailboxLocked):
        return locked_response(exc)
    if isinstance(exc, ResendTooSoon):
        return problem(429, "OTP_RESEND_WAIT", "Vui lòng chờ trước khi gửi lại mã.", exc.seconds)
    if isinstance(exc, InvalidOtp):
        return problem(401, "OTP_INVALID", "Mã không hợp lệ hoặc đã hết hiệu lực.")
    if isinstance(exc, AccountExists):
        return problem(
            409,
            "ACCOUNT_EXISTS",
            "Gmail này đã có tài khoản. Hãy đăng nhập hoặc chọn Quên mật khẩu để đặt mật khẩu.",
        )
    return problem(503, "OTP_UNAVAILABLE", "Tạm thời chưa thể xác minh Gmail.")


@router.post(
    "/register/request",
    response_model=OtpSent,
    summary="Đăng ký mới: gửi OTP xác minh Gmail",
    description=(
        "Dành cho Gmail chưa có tài khoản. Gmail đã dùng với luồng OTP cũ vẫn là tài khoản "
        "hiện có: hãy dùng /api/v1/auth/password/forgot/request để đặt mật khẩu lần đầu."
    ),
    responses=error_responses(409, 429, 503),
)
def register_request(body: RegistrationRequest, db: Database, settings: Configuration):
    try:
        request_code(
            db, settings, body.email, "register", hash_password(body.password.get_secret_value())
        )
    except (MailboxLocked, ResendTooSoon, AccountExists, OtpUnavailable, SQLAlchemyError) as exc:
        return otp_error(exc)
    return OtpSent()


@router.post(
    "/register/verify", response_model=LoginResponse, responses=error_responses(401, 409, 429, 503)
)
def register_verify(body: VerifyRequest, response: Response, db: Database, settings: Configuration):
    try:
        login = verify_registration(db, settings, body.email, body.otp)
    except (MailboxLocked, InvalidOtp, AccountExists, OtpUnavailable, SQLAlchemyError) as exc:
        return otp_error(exc)
    response.headers["Cache-Control"] = "no-store"
    return LoginResponse.from_session(login)


@router.post("/login", response_model=LoginResponse, responses=error_responses(401, 503))
def login(body: LoginRequest, response: Response, db: Database):
    try:
        session = login_with_password(db, body.email, body.password.get_secret_value())
    except InvalidCredentials:
        return problem(401, "INVALID_CREDENTIALS", "Gmail hoặc mật khẩu không đúng.")
    except SQLAlchemyError:
        return problem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể đăng nhập.")
    response.headers["Cache-Control"] = "no-store"
    return LoginResponse.from_session(session)


@router.post(
    "/password/forgot/request",
    response_model=OtpSent,
    summary="Quên mật khẩu hoặc tài khoản OTP cũ: gửi mã xác minh",
    description=(
        "Nhập Gmail đã có tài khoản. Sau khi nhận mã, gọi /password/forgot/verify; "
        "dùng resetToken trả về để gọi /password/forgot/complete với mật khẩu mới."
    ),
    responses=error_responses(429, 503),
)
def forgot_request(body: EmailRequest, db: Database, settings: Configuration):
    try:
        request_code(db, settings, body.email, "reset")
    except (MailboxLocked, ResendTooSoon, OtpUnavailable, SQLAlchemyError) as exc:
        return otp_error(exc)
    return OtpSent()


@router.post(
    "/password/forgot/verify",
    response_model=ResetVerified,
    responses=error_responses(401, 429, 503),
)
def forgot_verify(body: VerifyRequest, response: Response, db: Database, settings: Configuration):
    try:
        token = verify_reset_code(db, settings, body.email, body.otp)
    except (MailboxLocked, InvalidOtp, OtpUnavailable, SQLAlchemyError) as exc:
        return otp_error(exc)
    response.headers["Cache-Control"] = "no-store"
    return ResetVerified(resetToken=token)


@router.post("/password/forgot/complete", status_code=204, responses=error_responses(401, 503))
def forgot_complete(body: ResetCompleteRequest, db: Database):
    try:
        complete_password_reset(
            db, body.resetToken.get_secret_value(), body.newPassword.get_secret_value()
        )
    except InvalidReset:
        return problem(401, "RESET_INVALID", "Phiên đặt lại mật khẩu đã hết hiệu lực.")
    except SQLAlchemyError:
        return problem(503, "RESET_UNAVAILABLE", "Tạm thời chưa thể đổi mật khẩu.")
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
