from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.admin_directory.service import AdminDirectoryError
from app.api.admin_auth import AdminAccessError
from app.api.router import api_router
from app.api.routes.otp import problem
from app.core.config import get_settings
from app.core.database import get_engine
from app.core.problems import ApiProblem, api_problem_handler
from app.notifications.push import push_worker
from app.ownerapplication.service import OwnerApplicationError


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    async with push_worker():
        yield
    if get_engine.cache_info().currsize:
        get_engine().dispose()
        get_engine.cache_clear()


def create_app() -> FastAPI:
    settings = get_settings()
    docs_enabled = settings.app_env != "prod"
    application = FastAPI(
        title="Shuttle API",
        version="0.1.0",
        docs_url="/docs" if docs_enabled else None,
        redoc_url=None,
        openapi_url="/openapi.json" if docs_enabled else None,
        lifespan=lifespan,
    )
    application.include_router(api_router)
    application.add_exception_handler(ApiProblem, api_problem_handler)

    @application.exception_handler(AdminAccessError)
    async def admin_access_error(_: Request, exc: AdminAccessError) -> JSONResponse:
        return problem(exc.status, exc.code, exc.detail)

    @application.exception_handler(OwnerApplicationError)
    async def owner_application_error(_: Request, exc: OwnerApplicationError) -> JSONResponse:
        return problem(exc.status, exc.code, exc.detail)

    @application.exception_handler(AdminDirectoryError)
    async def admin_directory_error(_: Request, exc: AdminDirectoryError) -> JSONResponse:
        return problem(exc.status, exc.code, exc.detail)

    @application.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            media_type="application/problem+json",
            content={
                "type": "about:blank",
                "title": "Unprocessable Content",
                "status": 422,
                "code": "VALIDATION_ERROR",
                "detail": "Dữ liệu gửi lên không hợp lệ.",
                "fieldErrors": [
                    {
                        "field": ".".join(map(str, error["loc"][1:])),
                        "code": error["type"],
                        "message": error["msg"],
                    }
                    for error in exc.errors()
                ],
            },
        )

    return application


app = create_app()
