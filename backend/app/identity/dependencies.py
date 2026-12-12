from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.problems import ApiProblem
from app.identity.models import User, UserRole
from app.identity.sessions import InvalidSession
from app.identity.sessions import current_user as resolve_current_user

Database = Annotated[Session, Depends(get_db)]
BearerCredentials = Annotated[
    HTTPAuthorizationCredentials | None,
    Depends(HTTPBearer(auto_error=False)),
]


def get_current_user(
    response: Response,
    db: Database,
    credentials: BearerCredentials,
) -> User:
    response.headers["Cache-Control"] = "no-store"
    if credentials is None:
        raise ApiProblem(
            401,
            "AUTHENTICATION_REQUIRED",
            "Cần đăng nhập để thực hiện yêu cầu này.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        return resolve_current_user(db, credentials.credentials)
    except InvalidSession:
        raise ApiProblem(
            401,
            "SESSION_INVALID",
            "Phiên đăng nhập đã hết hiệu lực.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    except SQLAlchemyError:
        raise ApiProblem(
            503,
            "SESSION_UNAVAILABLE",
            "Tạm thời chưa thể xác minh phiên đăng nhập.",
        ) from None


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*role_codes: str) -> Callable[..., User]:
    required_roles = frozenset(role_codes)
    if not required_roles:
        raise ValueError("require_roles needs at least one role code")

    def dependency(db: Database, user: CurrentUser) -> User:
        try:
            has_role = db.scalar(
                select(UserRole.user_id)
                .where(
                    UserRole.user_id == user.id,
                    UserRole.role_code.in_(required_roles),
                )
                .limit(1)
            )
        except SQLAlchemyError:
            raise ApiProblem(
                503,
                "AUTHORIZATION_UNAVAILABLE",
                "Tạm thời chưa thể xác minh quyền truy cập.",
            ) from None

        if has_role is None:
            raise ApiProblem(403, "FORBIDDEN", "Bạn không có quyền thực hiện yêu cầu này.")
        return user

    return dependency
