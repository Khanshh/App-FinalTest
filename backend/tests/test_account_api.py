from datetime import UTC, datetime
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.account.schemas import (
    ProfileDto,
    SupportTicketDto,
)
from app.core.database import get_db
from app.identity.models import User
from app.main import app


def _client_with_fake_db() -> TestClient:
    def fake_db():
        yield MagicMock()

    app.dependency_overrides[get_db] = fake_db
    return TestClient(app)


def _fake_user() -> User:
    return User(
        id=uuid4(),
        email="minh.nguyen@gmail.com",
        full_name="Nguyễn Minh",
        phone="0912345678",
    )


def test_profile_requires_authentication():
    client = _client_with_fake_db()
    try:
        res = client.get("/api/v1/account/profile")
        assert res.status_code == 401
        assert res.headers["content-type"].startswith("application/problem+json")
        assert res.json()["code"] == "SESSION_INVALID"
    finally:
        app.dependency_overrides.clear()


def test_patch_profile_rejects_unknown_field_like_email():
    client = _client_with_fake_db()
    try:
        res = client.patch(
            "/api/v1/account/profile",
            headers={"Authorization": "Bearer test-token"},
            json={"email": "hack@example.com"},
        )
        assert res.status_code == 422
        assert res.json()["code"] == "VALIDATION_ERROR"
    finally:
        app.dependency_overrides.clear()


def test_patch_profile_success():
    client = _client_with_fake_db()
    user = _fake_user()
    expected = ProfileDto(
        userId=user.id,
        email=user.email,
        fullName="Nguyễn Minh Updated",
        phone="+84912345678",
        avatarUrl=None,
        dateOfBirth="1994-05-12",
        area="Tân Bình, TP. HCM",
        gender="MALE",
        roles=["CUSTOMER"],
        isOwner=False,
    )
    try:
        with (
            patch("app.api.routes.account.current_user", return_value=user),
            patch("app.api.routes.account.update_profile", return_value=expected),
        ):
            res = client.patch(
                "/api/v1/account/profile",
                headers={"Authorization": "Bearer test-token"},
                json={
                    "fullName": "Nguyễn Minh Updated",
                    "phone": "+84912345678",
                    "dateOfBirth": "1994-05-12",
                    "area": "Tân Bình, TP. HCM",
                    "gender": "MALE",
                },
            )
        assert res.status_code == 200
        assert res.json()["fullName"] == "Nguyễn Minh Updated"
        assert res.json()["email"] == "minh.nguyen@gmail.com"
    finally:
        app.dependency_overrides.clear()


def test_retired_payment_endpoints_are_not_available():
    client = _client_with_fake_db()
    try:
        assert client.get("/api/v1/owner/payment-qrs").status_code == 404
        assert client.put("/api/v1/owner/payment-qrs", json={}).status_code == 404
        assert client.post(f"/api/v1/bookings/{uuid4()}/report-transfer").status_code == 404
        assert client.post(f"/api/v1/owner/bookings/{uuid4()}/confirm-transfer").status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_support_ticket_allows_guest_and_returns_201():
    client = _client_with_fake_db()
    ticket = SupportTicketDto(
        id=uuid4(),
        category="COURT_ISSUE",
        subject="Đèn sân số 2 bị tắt",
        message="Đèn góc trái nhấp nháy trong giờ chơi.",
        contactPhone="0912345678",
        status="RECEIVED",
        createdAt=datetime.now(UTC),
    )
    try:
        with patch("app.api.routes.account.create_support_ticket", return_value=ticket):
            res = client.post(
                "/api/v1/support/tickets",
                json={
                    "category": "COURT_ISSUE",
                    "subject": "Đèn sân số 2 bị tắt",
                    "message": "Đèn góc trái nhấp nháy trong giờ chơi.",
                    "contactPhone": "0912345678",
                },
            )
        assert res.status_code == 201
        assert res.json()["status"] == "RECEIVED"
    finally:
        app.dependency_overrides.clear()


def test_retired_promotion_endpoints_are_not_available():
    with TestClient(app) as client:
        for path in ("/api/v1/promotions", "/api/v1/owner/promotions"):
            assert client.get(path).status_code == 404
        assert client.post("/api/v1/owner/promotions", json={}).status_code == 404
        assert client.patch(f"/api/v1/owner/promotions/{uuid4()}", json={}).status_code == 404
