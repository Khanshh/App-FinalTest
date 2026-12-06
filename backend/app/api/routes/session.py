from datetime import datetime
from http import HTTPStatus
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.identity.dependencies import CurrentUser
from app.identity.sessions import InvalidSession, LoginSession, refresh_session, revoke_session

router = APIRouter(prefix="/auth")
Database = Annotated[Session, Depends(get_db)]


class RefreshRequest(BaseModel):
    refreshToken: SecretStr = Field(min_length=1, max_length=256)


class UserResponse(BaseModel):
    userId: UUID
    email: str


class SessionResponse(BaseModel):
    userId: UUID
    email: str
    accessToken: str
    refreshToken: str
    tokenType: str = "Bearer"
    accessTokenExpiresAt: datetime
    refreshTokenExpiresAt: datetime

    @classmethod
    def from_session(cls, session: LoginSession) -> "SessionResponse":
        return cls(
            userId=session.user_id,
            email=session.email,
            accessToken=session.access_token,
            refreshToken=session.refresh_token,
            accessTokenExpiresAt=session.access_expires_at,
            refreshTokenExpiresAt=session.refresh_expires_at,
        )


def problem(status: int, code: str, detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        media_type="application/problem+json",
        headers={"Cache-Control": "no-store"},
        content={
            "type": "about:blank",
            "title": HTTPStatus(status).phrase,
            "status": status,
            "code": code,
            "detail": detail,
        },
    )


def expired():
    return problem(401, "SESSION_INVALID", "Phiên đăng nhập đã hết hiệu lực.")


@router.post("/refresh", response_model=SessionResponse)
def refresh(body: RefreshRequest, response: Response, db: Database):
    response.headers["Cache-Control"] = "no-store"
    try:
        return SessionResponse.from_session(refresh_session(db, body.refreshToken.get_secret_value()))
    except InvalidSession:
        return expired()
    except SQLAlchemyError:
        return problem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể khôi phục phiên.")


@router.post("/logout", status_code=204)
def logout(body: RefreshRequest, db: Database):
    try:
        revoke_session(db, body.refreshToken.get_secret_value())
    except SQLAlchemyError:
        return problem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể đăng xuất.")
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@router.get("/me", response_model=UserResponse)
def me(
    response: Response,
    user: CurrentUser,
) -> UserResponse:
    response.headers["Cache-Control"] = "no-store"
    return UserResponse(userId=user.id, email=user.email)
