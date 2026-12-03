from fastapi import APIRouter

from app.api.routes.health import router as health_router
from app.notifications.router import router as notifications_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router, tags=["health"])
api_router.include_router(notifications_router)
