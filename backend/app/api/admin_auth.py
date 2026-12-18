from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.service import get_user_roles
from app.core.database import get_db
from app.identity.sessions import InvalidSession, current_user


@dataclass
class AdminIdentity:
    user_id: UUID
    email: str
    roles: list[str]


class AdminAccessError(Exception):
    def __init__(self, status: int, code: str, detail: str):
        super().__init__(detail)
        self.status = status
        self.code = code
        self.detail = detail


def require_admin(
    db: Annotated[Session, Depends(get_db)],
    bearer: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))],
) -> AdminIdentity:
    try:
        if bearer is None:
            raise InvalidSession
        user = current_user(db, bearer.credentials)
        roles = get_user_roles(db, user.id)
    except InvalidSession as exc:
        raise AdminAccessError(401, "SESSION_INVALID", "Phiên đăng nhập không hợp lệ.") from exc
    except SQLAlchemyError as exc:
        raise AdminAccessError(
            503, "SESSION_UNAVAILABLE", "Tạm thời chưa thể xác minh quyền quản trị."
        ) from exc

    if "ADMIN" not in roles:
        raise AdminAccessError(403, "FORBIDDEN", "Tài khoản chưa có quyền quản trị.")
    return AdminIdentity(user_id=user.id, email=user.email, roles=roles)
