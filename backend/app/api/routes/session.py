from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.otp import LoginResponse, problem
from app.core.database import get_db
from app.identity.sessions import InvalidSession, current_user, refresh_session, revoke_session

router = APIRouter(prefix="/auth")
Database = Annotated[Session, Depends(get_db)]


class RefreshRequest(BaseModel):
    refreshToken: SecretStr = Field(min_length=1, max_length=256)


class UserResponse(BaseModel):
    userId: UUID
    email: str


def expired():
    return problem(401, "SESSION_INVALID", "Phiên đăng nhập đã hết hiệu lực.")


@router.post("/refresh", response_model=LoginResponse)
def refresh(body: RefreshRequest, response: Response, db: Database):
    response.headers["Cache-Control"] = "no-store"
    try:
        return LoginResponse.from_session(refresh_session(db, body.refreshToken.get_secret_value()))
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
    db: Database,
    bearer: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))],
):
    if bearer is None:
        return expired()
    try:
        user = current_user(db, bearer.credentials)
    except InvalidSession:
        return expired()
    except SQLAlchemyError:
        return problem(503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể tải tài khoản.")
    response.headers["Cache-Control"] = "no-store"
    return UserResponse(userId=user.id, email=user.email)
