from fastapi import APIRouter

from app.api.routes.account import router as account_router
from app.api.routes.admin import router as admin_router
from app.api.routes.dev_session import router as dev_session_router
from app.api.routes.health import router as health_router
from app.api.routes.otp import router as otp_router
from app.api.routes.owner_applications import router as owner_applications_router
from app.api.routes.owner_venues import router as owner_venues_router
from app.api.routes.session import router as session_router
from app.api.routes.venues import router as venues_router
from app.booking.router import router as bookings_router
from app.chat.router import router as conversations_router
from app.media.router import router as media_router
from app.notifications.router import router as notifications_router
from app.reviews.router import router as reviews_router
from app.venue.router import router as venue_creation_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(admin_router, tags=["admin"])
api_router.include_router(health_router, tags=["health"])
api_router.include_router(otp_router, tags=["identity"])
api_router.include_router(session_router, tags=["identity"])
api_router.include_router(notifications_router)
api_router.include_router(bookings_router)
api_router.include_router(reviews_router)
api_router.include_router(account_router, tags=["account"])
api_router.include_router(owner_applications_router, tags=["owner-applications"])
api_router.include_router(owner_venues_router, tags=["owner-venues"])
api_router.include_router(venues_router, tags=["venues"])
api_router.include_router(dev_session_router, tags=["development"])
api_router.include_router(conversations_router, tags=["chat"])
api_router.include_router(media_router, tags=["media"])
api_router.include_router(venue_creation_router, tags=["venues"])
