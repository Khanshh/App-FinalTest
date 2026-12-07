from fastapi import APIRouter

from app.chat.router import router as conversations_router
from app.media.router import router as media_router
from app.venue.router import router as owner_venues_router
from app.api.routes.health import router as health_router
from app.api.routes.dev_session import router as dev_session_router
from app.api.routes.session import router as session_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router, tags=["health"])
api_router.include_router(session_router, tags=["identity"])
api_router.include_router(dev_session_router, tags=["development"])
api_router.include_router(conversations_router, tags=["chat"])
api_router.include_router(media_router, tags=["media"])
api_router.include_router(owner_venues_router, tags=["venue"])
