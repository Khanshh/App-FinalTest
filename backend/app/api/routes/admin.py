from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel

from app.api.admin_auth import AdminIdentity, require_admin

router = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])


class AdminMeResponse(BaseModel):
    userId: UUID
    email: str
    roles: list[str]


@router.get("/me", response_model=AdminMeResponse)
def admin_me(response: Response, admin: Annotated[AdminIdentity, Depends(require_admin)]):
    response.headers["Cache-Control"] = "no-store"
    return AdminMeResponse(userId=admin.user_id, email=admin.email, roles=admin.roles)
