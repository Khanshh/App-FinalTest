from http import HTTPStatus
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.identity.sessions import InvalidSession, current_session
from app.notifications import push, service
from app.notifications.schemas import (
    MarkAllReadResponse,
    NotificationPageResponse,
    NotificationResponse,
    ProblemDetails,
    PushRegistration,
    PushStatus,
    UnreadCountResponse,
)


def authenticated_session(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
    db: Annotated[Session, Depends(get_db)],
) -> tuple[UUID, UUID]:
    if credentials is not None:
        try:
            login = current_session(db, credentials.credentials)
            return login.user_id, login.id
        except InvalidSession:
            pass
    raise HTTPException(401, "Authentication required.", headers={"WWW-Authenticate": "Bearer"})


Login = Annotated[tuple[UUID, UUID], Depends(authenticated_session)]


def authenticated_recipient_id(login: Login) -> UUID:
    return login[0]


def _problem(request: Request, status: int, code: str, detail: str, headers=None) -> JSONResponse:
    problem = ProblemDetails(
        status=status,
        title=HTTPStatus(status).phrase,
        code=code,
        detail=detail,
        instance=request.url.path,
        request_id=uuid4(),
    )
    return JSONResponse(
        problem.model_dump(mode="json", by_alias=True),
        status_code=status,
        media_type="application/problem+json",
        headers=headers,
    )


class InboxRoute(APIRoute):
    """Render inbox errors as Problem Details without changing other modules' handlers."""

    def get_route_handler(self):
        handle = super().get_route_handler()

        async def handle_inbox(request: Request):
            try:
                response = await handle(request)
            except RequestValidationError as exc:
                detail = "; ".join(f"{error['loc'][-1]}: {error['msg']}" for error in exc.errors())
                response = _problem(request, 422, "VALIDATION_ERROR", detail)
            except HTTPException as exc:
                if exc.status_code not in (401, 404):
                    raise
                code = "AUTHENTICATION_REQUIRED" if exc.status_code == 401 else "RESOURCE_NOT_FOUND"
                response = _problem(request, exc.status_code, code, exc.detail, exc.headers)
            response.headers["Cache-Control"] = "no-store"
            return response

        return handle_inbox


problem_content = {"application/problem+json": {"schema": ProblemDetails.model_json_schema()}}
router = APIRouter(
    prefix="/notifications",
    tags=["notifications"],
    route_class=InboxRoute,
    responses={401: {"description": "Authentication required", "content": problem_content}},
)
invalid_parameters = {"description": "Invalid request parameters", "content": problem_content}
Recipient = Annotated[UUID, Depends(authenticated_recipient_id)]
Database = Annotated[Session, Depends(get_db)]


@router.put("/device", responses={422: invalid_parameters})
def register_device(body: PushRegistration, login: Login, db: Database) -> PushStatus:
    if not push.configured():
        return PushStatus(registered=False)
    push.register(db, login[1], body.token.get_secret_value())
    db.commit()
    return PushStatus(registered=True)


@router.delete("/device", status_code=204)
def unregister_device(login: Login, db: Database) -> Response:
    push.unregister(db, login[1])
    db.commit()
    return Response(status_code=204)


@router.get("", responses={422: invalid_parameters})
def list_notifications(
    recipient: Recipient,
    db: Database,
    page: Annotated[int, Query(ge=0)] = 0,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> NotificationPageResponse:
    result = service.get_notifications(db, recipient, page=page, size=size)
    return NotificationPageResponse.model_validate(result)


@router.get("/unread-count")
def unread_count(recipient: Recipient, db: Database) -> UnreadCountResponse:
    return UnreadCountResponse(unread_count=service.get_unread_count(db, recipient))


@router.patch("/read-all")
def read_all_notifications(recipient: Recipient, db: Database) -> MarkAllReadResponse:
    updated = service.mark_all_as_read(db, recipient)
    db.commit()
    return MarkAllReadResponse(updated_count=updated)


@router.patch(
    "/{notificationId}/read",
    responses={
        404: {"description": "Notification not found in this inbox", "content": problem_content},
        422: invalid_parameters,
    },
)
def read_notification(
    notification_id: Annotated[UUID, Path(alias="notificationId")],
    recipient: Recipient,
    db: Database,
) -> NotificationResponse:
    item = service.mark_as_read(db, recipient, notification_id)
    if item is None:
        raise HTTPException(404, "Notification not found.")
    response = NotificationResponse.model_validate(item)
    db.commit()
    return response


@router.delete(
    "/{notificationId}",
    status_code=204,
    responses={
        404: {"description": "Notification not found in this inbox", "content": problem_content},
        422: invalid_parameters,
    },
)
def delete_notification(
    notification_id: Annotated[UUID, Path(alias="notificationId")],
    recipient: Recipient,
    db: Database,
) -> Response:
    if not service.delete_notification(db, recipient, notification_id):
        raise HTTPException(404, "Notification not found.")
    db.commit()
    return Response(status_code=204)
