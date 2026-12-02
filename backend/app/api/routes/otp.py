from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.identity.otp import (
    RESEND_SECONDS,
    TTL_SECONDS,
    OtpUnavailable,
    ResendTooSoon,
    request_login_code,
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


@router.post("/request", response_model=OtpSent)
def request_otp(
    body: OtpRequest,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> OtpSent | JSONResponse:
    try:
        request_login_code(db, settings, body.email)
    except ResendTooSoon as exc:
        return JSONResponse(
            status_code=429,
            media_type="application/problem+json",
            headers={"Retry-After": str(exc.seconds)},
            content={
                "type": "about:blank",
                "title": "Too Many Requests",
                "status": 429,
                "code": "OTP_RESEND_WAIT",
                "detail": "Vui lòng chờ trước khi gửi lại mã.",
            },
        )
    except (OtpUnavailable, SQLAlchemyError):
        return JSONResponse(
            status_code=503,
            media_type="application/problem+json",
            content={
                "type": "about:blank",
                "title": "Service Unavailable",
                "status": 503,
                "code": "OTP_UNAVAILABLE",
                "detail": "Tạm thời chưa thể gửi mã đăng nhập.",
            },
        )
    return OtpSent()
