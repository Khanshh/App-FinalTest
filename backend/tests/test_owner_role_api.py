from datetime import UTC, datetime
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.account.service import ForbiddenError, ResourceNotFoundError
from app.booking.schemas import (
    BookingTimelineEventDto,
    OwnerBookingDetailDto,
    OwnerCourtDto,
    OwnerDailyStatsDto,
    OwnerScheduleSlotDto,
    OwnerVenueScheduleDto,
    OwnerVenuesOverviewDto,
    OwnerVenueSummaryDto,
)
from app.core.config import get_settings
from app.core.database import get_db
from app.identity.models import User
from app.main import app
from app.ownerapplication.schemas import OwnerApplicationDto
from app.ownerapplication.service import ApplicationNotFoundError, ApplicationStateError


def _client_with_fake_db() -> TestClient:
    def fake_db():
        yield MagicMock()

    app.dependency_overrides[get_db] = fake_db
    return TestClient(app)


def _fake_user() -> User:
    return User(
        id=uuid4(),
        email="owner.minh@gmail.com",
        full_name="Nguyễn Minh",
        phone="0912345678",
    )


def test_submit_owner_application_requires_auth():
    client = _client_with_fake_db()
    try:
        res = client.post(
            "/api/v1/owner-applications",
            json={
                "applicantName": "Nguyễn Minh",
                "venueName": "Tân Bình Arena",
                "hourlyPriceVnd": "120000",
                "address": "145 Trường Chinh, Q.12",
            },
        )
        assert res.status_code == 401
        assert res.json()["code"] == "SESSION_INVALID"
    finally:
        app.dependency_overrides.clear()


def test_submit_owner_application_success():
    client = _client_with_fake_db()
    user = _fake_user()
    now = datetime.now(UTC)
    expected = OwnerApplicationDto(
        id=uuid4(),
        applicationCode="HS-202601",
        applicantName="Nguyễn Minh",
        venueName="Tân Bình Arena",
        hourlyPriceVnd="120000",
        address="145 Trường Chinh, P. Tân Hưng Thuận, Q.12",
        contactPhone="0912345678",
        attachments=["gpkd.jpg"],
        status="PENDING",
        rejectionReason=None,
        createdVenueId=None,
        createdAt=now,
        updatedAt=now,
        reviewedAt=None,
    )
    try:
        with (
            patch("app.api.routes.owner_applications._resolve_user", return_value=user),
            patch(
                "app.api.routes.owner_applications.create_owner_application",
                return_value=expected,
            ),
        ):
            res = client.post(
                "/api/v1/owner-applications",
                headers={"Authorization": "Bearer valid-token"},
                json={
                    "applicantName": "Nguyễn Minh",
                    "venueName": "Tân Bình Arena",
                    "hourlyPriceVnd": "120.000",
                    "address": "145 Trường Chinh, P. Tân Hưng Thuận, Q.12",
                    "attachments": ["gpkd.jpg"],
                },
            )
            assert res.status_code == 201
            body = res.json()
            assert body["applicationCode"] == "HS-202601"
            assert body["hourlyPriceVnd"] == "120000"
            assert body["status"] == "PENDING"
    finally:
        app.dependency_overrides.clear()


def test_submit_owner_application_conflict():
    client = _client_with_fake_db()
    user = _fake_user()
    try:
        with (
            patch("app.api.routes.owner_applications._resolve_user", return_value=user),
            patch(
                "app.api.routes.owner_applications.create_owner_application",
                side_effect=ApplicationStateError("Bạn đã gửi hồ sơ chờ duyệt cho cơ sở này."),
            ),
        ):
            res = client.post(
                "/api/v1/owner-applications",
                headers={"Authorization": "Bearer valid-token"},
                json={
                    "applicantName": "Nguyễn Minh",
                    "venueName": "Tân Bình Arena",
                    "hourlyPriceVnd": "120000",
                    "address": "145 Trường Chinh, Q.12",
                },
            )
            assert res.status_code == 409
            assert res.json()["code"] == "APPLICATION_CONFLICT"
    finally:
        app.dependency_overrides.clear()


def test_patch_owner_application_not_found():
    client = _client_with_fake_db()
    user = _fake_user()
    try:
        with (
            patch("app.api.routes.owner_applications._resolve_user", return_value=user),
            patch(
                "app.api.routes.owner_applications.update_owner_application",
                side_effect=ApplicationNotFoundError,
            ),
        ):
            res = client.patch(
                f"/api/v1/owner-applications/{uuid4()}",
                headers={"Authorization": "Bearer valid-token"},
                json={"venueName": "Updated Arena"},
            )
            assert res.status_code == 404
            assert res.json()["code"] == "RESOURCE_NOT_FOUND"
    finally:
        app.dependency_overrides.clear()


def test_auto_approve_owner_application_success():
    client = _client_with_fake_db()
    app.dependency_overrides[get_settings] = lambda: MagicMock(app_env="local")
    user = _fake_user()
    app_id = uuid4()
    venue_id = uuid4()
    now = datetime.now(UTC)
    approved = OwnerApplicationDto(
        id=app_id,
        applicationCode="HS-202601",
        applicantName="Nguyễn Minh",
        venueName="Tân Bình Arena",
        hourlyPriceVnd="120000",
        address="145 Trường Chinh, Q.12",
        contactPhone="0912345678",
        attachments=[],
        status="APPROVED",
        rejectionReason=None,
        createdVenueId=venue_id,
        createdAt=now,
        updatedAt=now,
        reviewedAt=now,
    )
    try:
        with (
            patch("app.api.routes.owner_applications._resolve_user", return_value=user),
            patch(
                "app.api.routes.owner_applications.auto_approve_owner_application",
                return_value=approved,
            ),
        ):
            res = client.post(
                f"/api/v1/owner-applications/{app_id}/auto-approve",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res.status_code == 200
            assert res.json()["status"] == "APPROVED"
            assert res.json()["createdVenueId"] == str(venue_id)
    finally:
        app.dependency_overrides.clear()


def test_auto_approve_owner_application_not_enabled_in_production():
    client = _client_with_fake_db()
    app.dependency_overrides[get_settings] = lambda: MagicMock(app_env="prod")
    try:
        with patch("app.api.routes.owner_applications.auto_approve_owner_application") as approve:
            response = client.post(f"/api/v1/owner-applications/{uuid4()}/auto-approve")
            assert response.status_code == 404
            approve.assert_not_called()
    finally:
        app.dependency_overrides.clear()


def test_owner_venues_forbidden_for_customer():
    client = _client_with_fake_db()
    user = _fake_user()
    try:
        with (
            patch("app.api.routes.owner_venues._resolve_user", return_value=user),
            patch("app.api.routes.owner_venues.list_owner_venues", side_effect=ForbiddenError),
        ):
            res = client.get(
                "/api/v1/owner/venues",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res.status_code == 403
            assert res.json()["code"] == "FORBIDDEN"
    finally:
        app.dependency_overrides.clear()


def test_owner_venues_and_schedule_success():
    client = _client_with_fake_db()
    user = _fake_user()
    venue_id = uuid4()
    court_id = uuid4()
    booking_id = uuid4()
    now = datetime.now(UTC)

    venue_summary = OwnerVenueSummaryDto(
        id=venue_id,
        name="Tân Bình Arena",
        address="145 Trường Chinh, Q.12",
        district="Q.12",
        contactPhone="0912345678",
        courtCount=6,
        activeCourtCount=6,
        isActive=True,
        openingHour=6,
        closingHour=22,
    )
    overview = OwnerVenuesOverviewDto(
        venues=[venue_summary],
        totalBookingsCount=128,
        totalRevenueVnd="14200000",
        occupancyPercent=72,
    )
    schedule = OwnerVenueScheduleDto(
        venue=venue_summary,
        date="2026-05-12",
        selectedCourtId=court_id,
        courts=[
            OwnerCourtDto(
                id=court_id,
                venueId=venue_id,
                name="Sân 3",
                courtCategory="Thảm tiêu chuẩn",
                description=None,
                hourlyPriceVnd="120000",
                openingHour=6,
                closingHour=22,
                isActive=True,
                imageUrls=[],
                updatedAt=now,
            )
        ],
        stats=OwnerDailyStatsDto(
            bookingsCount=10,
            averageRevenueVnd="147000",
            occupancyPercent=67,
        ),
        slots=[
            OwnerScheduleSlotDto(
                time="18:00",
                endTime="18:30",
                status="BOOKED",
                priceVnd="120000",
                bookingId=booking_id,
                bookingCode="SHT-2849",
                customerShortName="Minh",
                customerName="Nguyễn Minh",
            )
        ],
    )

    try:
        with (
            patch("app.api.routes.owner_venues._resolve_user", return_value=user),
            patch("app.api.routes.owner_venues.list_owner_venues", return_value=overview),
            patch("app.api.routes.owner_venues.get_owner_venue_schedule", return_value=schedule),
        ):
            res_venues = client.get(
                "/api/v1/owner/venues",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res_venues.status_code == 200
            assert res_venues.json()["venues"][0]["name"] == "Tân Bình Arena"

            res_sched = client.get(
                f"/api/v1/owner/venues/{venue_id}/schedule?date=2026-05-12",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res_sched.status_code == 200
            sched_body = res_sched.json()
            assert sched_body["stats"]["occupancyPercent"] == 67
            assert sched_body["slots"][0]["bookingCode"] == "SHT-2849"
    finally:
        app.dependency_overrides.clear()


def test_create_owner_court_success():
    client = _client_with_fake_db()
    user = _fake_user()
    venue_id = uuid4()
    now = datetime.now(UTC)
    created = OwnerCourtDto(
        id=uuid4(),
        venueId=venue_id,
        name="Sân 7",
        courtCategory="Sân đôi",
        description=None,
        hourlyPriceVnd="120000",
        openingHour=6,
        closingHour=22,
        isActive=True,
        imageUrls=[],
        updatedAt=now,
    )
    try:
        with (
            patch("app.api.routes.owner_venues._resolve_user", return_value=user),
            patch("app.api.routes.owner_venues.create_owner_court", return_value=created),
        ):
            res = client.post(
                f"/api/v1/owner/venues/{venue_id}/courts",
                headers={"Authorization": "Bearer valid-token"},
                json={
                    "name": "Sân 7",
                    "courtCategory": "Sân đôi",
                    "hourlyPriceVnd": "120.000",
                    "openingHour": 6,
                    "closingHour": 22,
                    "isActive": True,
                    "imageUrls": [],
                },
            )
            assert res.status_code == 201
            assert res.json()["name"] == "Sân 7"
            assert res.json()["hourlyPriceVnd"] == "120000"
    finally:
        app.dependency_overrides.clear()


def test_owner_booking_detail_success_and_not_found():
    client = _client_with_fake_db()
    user = _fake_user()
    booking_id = uuid4()
    now = datetime.now(UTC)
    detail = OwnerBookingDetailDto(
        id=booking_id,
        bookingCode="SHT-2849",
        status="CONFIRMED",
        paymentStatus="PAID",
        customerName="Nguyễn Minh",
        customerPhone="+84 912 345 678",
        venueId=uuid4(),
        venueName="Tân Bình Arena",
        courtId=uuid4(),
        courtName="Sân 3",
        courtCategory="Thảm tiêu chuẩn",
        bookingDate="2026-05-12",
        startTime="18:00",
        endTime="19:30",
        playerCount=4,
        totalPriceVnd="180000",
        customerNote="Cho e mượn 2 ống cầu",
        timeline=[
            BookingTimelineEventDto(key="BOOKED", label="Khách đặt sân", timestamp=now),
        ],
    )
    try:
        with (
            patch("app.api.routes.owner_venues._resolve_user", return_value=user),
            patch("app.api.routes.owner_venues.get_owner_booking_detail", return_value=detail),
        ):
            res = client.get(
                f"/api/v1/owner/bookings/{booking_id}",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res.status_code == 200
            assert res.json()["bookingCode"] == "SHT-2849"
            assert res.json()["totalPriceVnd"] == "180000"

        with (
            patch("app.api.routes.owner_venues._resolve_user", return_value=user),
            patch(
                "app.api.routes.owner_venues.get_owner_booking_detail",
                side_effect=ResourceNotFoundError,
            ),
        ):
            res_missing = client.get(
                f"/api/v1/owner/bookings/{uuid4()}",
                headers={"Authorization": "Bearer valid-token"},
            )
            assert res_missing.status_code == 404
    finally:
        app.dependency_overrides.clear()
