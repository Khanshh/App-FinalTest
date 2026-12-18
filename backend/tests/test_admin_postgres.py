from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, update
from sqlalchemy.orm import sessionmaker

from app.core.database import get_db
from app.identity.models import AuthSession, User, UserRole
from app.identity.otp import hash_password
from app.main import create_app

pytestmark = pytest.mark.integration
ADMIN_ME = "/api/v1/admin/me"


@pytest.fixture
def admin_account(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                sessions = sessionmaker(bind=connection, join_transaction_mode="create_savepoint")
                user_id = uuid4()
                credentials = {"email": f"{user_id.hex}@gmail.com", "password": uuid4().hex}
                with sessions.begin() as db:
                    db.add(
                        User(
                            id=user_id,
                            email=credentials["email"],
                            password_hash=hash_password(credentials["password"]),
                        )
                    )
                    db.flush()
                    db.add(UserRole(user_id=user_id, role_code="ADMIN"))

                def test_db():
                    with sessions() as db:
                        yield db

                app = create_app()
                app.dependency_overrides[get_db] = test_db
                with TestClient(app) as client:
                    yield client, sessions, user_id, credentials
            finally:
                transaction.rollback()
    finally:
        engine.dispose()


def login(client, credentials):
    response = client.post("/api/v1/auth/login", json=credentials)
    assert response.status_code == 200
    return response.json()


def bearer(session):
    return {"Authorization": f"Bearer {session['accessToken']}"}


def test_role_revocation_applies_to_existing_session(admin_account):
    client, sessions, user_id, credentials = admin_account
    headers = bearer(login(client, credentials))
    assert client.get(ADMIN_ME, headers=headers).status_code == 200
    assert client.get("/api/v1/owner/payment-qrs", headers=headers).status_code == 403
    with sessions.begin() as db:
        db.execute(
            delete(UserRole).where(UserRole.user_id == user_id, UserRole.role_code == "ADMIN")
        )
    assert client.get(ADMIN_ME, headers=headers).status_code == 403
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json() == {"userId": str(user_id), "email": credentials["email"]}


def test_logout_revokes_only_selected_session(admin_account):
    client, _, _, credentials = admin_account
    first = login(client, credentials)
    second = login(client, credentials)
    assert client.get(ADMIN_ME, headers=bearer(first)).status_code == 200
    refresh = {"refreshToken": first["refreshToken"]}
    assert client.post("/api/v1/auth/logout", json=refresh).status_code == 204
    assert client.get(ADMIN_ME, headers=bearer(first)).status_code == 401
    assert client.post("/api/v1/auth/refresh", json=refresh).status_code == 401
    assert client.get(ADMIN_ME, headers=bearer(second)).status_code == 200


def test_expired_access_token_can_be_refreshed(admin_account):
    client, sessions, user_id, credentials = admin_account
    session = login(client, credentials)
    with sessions.begin() as db:
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id)
            .values(access_expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
    assert client.get(ADMIN_ME, headers=bearer(session)).status_code == 401
    refreshed = client.post("/api/v1/auth/refresh", json={"refreshToken": session["refreshToken"]})
    assert refreshed.status_code == 200
    assert client.get(ADMIN_ME, headers=bearer(refreshed.json())).status_code == 200


def test_mobile_submission_admin_review_and_owner_access(admin_account):
    client, sessions, _, credentials = admin_account
    admin = bearer(login(client, credentials))
    applicant = {"email": f"{uuid4().hex}@gmail.com", "password": uuid4().hex}
    user_id = uuid4()
    with sessions.begin() as db:
        db.add(
            User(
                id=user_id,
                email=applicant["email"],
                password_hash=hash_password(applicant["password"]),
            )
        )
        db.flush()
        db.add(UserRole(user_id=user_id, role_code="CUSTOMER"))
    customer = bearer(login(client, applicant))
    payload = {
        "applicantName": "Test Owner",
        "venueName": "Test Arena",
        "hourlyPriceVnd": "120000",
        "address": "Test address",
        "attachments": ["file:///first.jpg", "file:///second.jpg"],
    }
    mobile = "/api/v1/owner-applications"
    response = client.post(mobile, headers=customer, json=payload)
    assert response.status_code == 201
    submitted = response.json()
    assert submitted["attachments"] == payload["attachments"]
    app_id = submitted["id"]
    detail = f"/api/v1/admin/applications/{app_id}"
    assert client.get(detail, headers=customer).status_code == 403
    assert client.get("/api/v1/owner/venues", headers=customer).status_code == 403
    summary = client.get(detail, headers=admin).json()
    assert summary["applicantEmail"] == applicant["email"]
    assert summary["facilityName"] == payload["venueName"]
    assert [doc["fileUrl"] for doc in summary["documents"]] == payload["attachments"]
    assert (
        client.post(detail + "/reject", headers=admin, json={"reason": "Missing phone"}).status_code
        == 200
    )
    changes = {"contactPhone": "0912345678", "attachments": ["file:///updated.jpg"]}
    updated = client.patch(f"{mobile}/{app_id}", headers=customer, json=changes)
    assert updated.status_code == 200
    assert updated.json()["reviewedAt"] is None
    pending = client.get(detail, headers=admin).json()
    assert pending["status"] == "PENDING"
    assert pending["reviewerEmail"] is None
    assert [doc["fileUrl"] for doc in pending["documents"]] == changes["attachments"]
    approved = client.post(detail + "/approve", headers=admin)
    assert approved.status_code == 200
    assert client.post(detail + "/approve", headers=admin).status_code == 409
    mine = client.get(mobile + "/me", headers=customer).json()[0]
    assert mine["status"] == "APPROVED"
    assert mine["applicationCode"] == submitted["applicationCode"]
    assert mine["createdVenueId"] == approved.json()["venueId"]
    assert mine["hourlyPriceVnd"] == payload["hourlyPriceVnd"]
    assert mine["attachments"] == changes["attachments"]
    venue = client.get("/api/v1/owner/venues", headers=customer).json()["venues"][0]
    assert venue["id"] == mine["createdVenueId"]
    assert venue["courtCount"] == 1
    assert client.patch(f"{mobile}/{app_id}", headers=customer, json=changes).status_code == 400
    reviews = client.get(detail, headers=admin).json()["reviews"]
    assert sorted(row["decision"] for row in reviews) == ["APPROVED", "REJECTED"]
