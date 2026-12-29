from datetime import UTC, datetime, timedelta
from io import BytesIO
from unittest.mock import patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, delete, update
from sqlalchemy.orm import sessionmaker

from app.booking.models import Booking
from app.core.database import get_db
from app.identity.models import AuthSession, User, UserRole
from app.identity.otp import hash_password
from app.main import create_app
from app.reviews.models import Review
from app.venue.models import Court, Venue
from app.venue.service import get_public_venue_detail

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
    assert client.get("/api/v1/owner/promotions", headers=headers).status_code == 404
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


def test_mobile_submission_admin_review_and_owner_access(admin_account, tmp_path, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "media_storage_dir", tmp_path)
    data = BytesIO()
    Image.new("RGB", (1600, 900), "green").save(data, format="PNG")
    photo = data.getvalue()

    def upload(headers, purpose):
        result = client.post(
            f"/api/v1/media?purpose={purpose}",
            headers=headers,
            files={"file": ("photo.png", photo, "image/png")},
        )
        assert result.status_code == 201
        return result.json()["url"]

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
    avatar = upload(customer, "avatar")
    profile = "/api/v1/account/profile"
    assert (
        client.patch(profile, headers=customer, json={"avatarUrl": "file:///a.png"}).status_code
        == 422
    )
    assert client.patch(profile, headers=admin, json={"avatarUrl": avatar}).status_code == 422
    assert client.patch(profile, headers=customer, json={"avatarUrl": avatar}).status_code == 200
    assert client.get(profile, headers=customer).json()["avatarUrl"] == avatar
    assert client.get(avatar, headers=customer).content == photo
    assert client.get(avatar, headers=admin).status_code == 404
    assert client.get(avatar).status_code == 401
    assert (
        client.patch(profile, headers=customer, json={"avatarUrl": None}).json()["avatarUrl"]
        is None
    )
    payload = {
        "applicantName": "Test Owner",
        "venueName": "Test Arena",
        "hourlyPriceVnd": "120000",
        "address": "Test address",
        "attachments": [upload(customer, "application"), upload(customer, "application")],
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
    doc = summary["documents"][0]
    preview = detail + "/documents/" + doc["id"] + "/image"
    assert client.get(preview, headers=customer).status_code == 403
    assert client.get(preview, headers=admin).content == photo
    assert client.get(doc["fileUrl"], headers=admin).status_code == 404
    assert summary["applicantEmail"] == applicant["email"]
    assert summary["facilityName"] == payload["venueName"]
    assert [doc["fileUrl"] for doc in summary["documents"]] == payload["attachments"]
    assert (
        client.post(detail + "/reject", headers=admin, json={"reason": "Missing phone"}).status_code
        == 200
    )
    changes = {"contactPhone": "0912345678", "attachments": [upload(customer, "application")]}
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
    assert client.get(preview, headers=admin).status_code == 404
    venue_id = venue["id"]
    path = f"/api/v1/owner/venues/{venue_id}/courts"
    court = {"name": "Court B", "hourlyPriceVnd": "120000"}
    for bad in (avatar, changes["attachments"][0], "content://camera", upload(admin, "court")):
        invalid = client.post(path, headers=customer, json={**court, "imageUrls": [bad]})
        assert invalid.status_code == 422
    url = upload(customer, "court")
    court["imageUrls"] = [url]
    added = client.post(path, headers=customer, json=court)
    assert added.status_code == 201
    public = client.get(f"/api/v1/venues/{venue_id}").json()
    cover = public["coverUrl"]
    assert cover and client.get(cover).content == photo
    assert any(c["imageUrls"] == [cover] for c in public["courts"])
    venue_list = client.get("/api/v1/venues", params={"q": public["name"]}).json()
    thumbnail = next(row["coverUrl"] for row in venue_list["items"] if row["id"] == venue_id)
    assert thumbnail.rsplit("/", 1)[0] == cover.rsplit("/", 1)[0]
    assert thumbnail != cover
    thumbnail_response = client.get(thumbnail)
    assert thumbnail_response.status_code == 200
    assert thumbnail_response.headers["content-type"] == "image/webp"
    with Image.open(BytesIO(thumbnail_response.content)) as image:
        assert image.size == (480, 270)
    assert client.get(cover.rsplit("/", 1)[0] + "/" + avatar.split("/")[-1]).status_code == 404
    updated = client.patch(
        path + "/" + added.json()["id"], headers=customer, json={"imageUrls": []}
    )
    assert updated.status_code == 200
    assert client.get(cover).status_code == 404
    assert client.get(thumbnail).status_code == 404
    assert client.patch(f"{mobile}/{app_id}", headers=customer, json=changes).status_code == 400
    reviews = client.get(detail, headers=admin).json()["reviews"]
    assert sorted(row["decision"] for row in reviews) == ["APPROVED", "REJECTED"]


def test_admin_and_account_read_actual_customer_bookings(admin_account):
    client, sessions, user_id, credentials = admin_account
    headers = bearer(login(client, credentials))
    now = datetime.now(UTC)
    with sessions.begin() as db:
        venue = Venue(
            id=uuid4(), owner_id=user_id, name="Test venue", opening_hour=6, closing_hour=22
        )
        db.add(venue)
        db.flush()
        court = Court(id=uuid4(), venue_id=venue.id, name="Court", hourly_price_vnd=100000)
        db.add(court)
        db.flush()
        for days, status in [(2, "CONFIRMED"), (1, "CANCELLED"), (-1, "CONFIRMED")]:
            start = now - timedelta(days=days)
            db.add(
                Booking(
                    booking_code=uuid4().hex,
                    customer_id=user_id,
                    court_id=court.id,
                    start_at=start,
                    end_at=start + timedelta(minutes=90),
                    status=status,
                    cancelled_at=now if status == "CANCELLED" else None,
                )
            )
    users = client.get("/api/v1/admin/users", headers=headers).json()["items"]
    assert next(row for row in users if row["id"] == str(user_id))["bookingCount"] == 3
    detail = client.get(f"/api/v1/admin/users/{user_id}", headers=headers).json()
    assert detail["stats"] == {"bookings": 3, "hours": 1.5, "cancellations": 1}
    assert len(detail["recentBookings"]) == 3
    stats = client.get("/api/v1/account/overview", headers=headers).json()["stats"]
    assert stats["playHours"] == 1.5
    assert stats["bookingsCount"] == 3


def test_venue_metrics_use_reviews_and_live_booking_windows(admin_account):
    _, sessions, user_id, _ = admin_account
    now = datetime(2026, 3, 1, 0, tzinfo=UTC)
    with sessions.begin() as db, patch("app.venue.service.utc_now", return_value=now):
        venue = Venue(
            id=uuid4(),
            owner_id=user_id,
            name="Test venue",
            address="Test address",
            contact_phone="0900000000",
            opening_hour=8,
            closing_hour=10,
        )
        db.add(venue)
        db.flush()
        court = Court(
            id=uuid4(),
            venue_id=venue.id,
            name="Court",
            hourly_price_vnd=100000,
            opening_hour=8,
            closing_hour=10,
        )
        db.add(court)
        db.flush()
        summary = get_public_venue_detail(db, venue.id)
        assert (summary.rating, summary.reviewCount, summary.availableSlotsToday) == (0, 0, 4)
        for day in (-1, 0):
            start = now + timedelta(days=day, hours=1)
            booking = Booking(
                booking_code=uuid4().hex,
                customer_id=user_id,
                court_id=court.id,
                start_at=start,
                end_at=start + timedelta(minutes=60),
                status="CONFIRMED",
            )
            db.add(booking)
            db.flush()
            if day == -1:
                db.add(Review(booking_id=booking.id, author_id=user_id, rating=5))
        db.flush()
        summary = get_public_venue_detail(db, venue.id)
        assert (summary.rating, summary.reviewCount, summary.availableSlotsToday) == (5, 1, 2)


def test_venue_chat_avatar_follows_profile_and_is_private(admin_account, tmp_path, monkeypatch):
    from app.core.config import get_settings
    from app.venue.service import create_venue

    monkeypatch.setattr(get_settings(), "media_storage_dir", tmp_path)
    client, sessions, _, credentials = admin_account
    outsider = bearer(login(client, credentials))

    def participant(role):
        uid = uuid4()
        login_data = {"email": f"{uid.hex}@gmail.com", "password": uuid4().hex}
        with sessions.begin() as db:
            db.add(
                User(
                    id=uid,
                    email=login_data["email"],
                    password_hash=hash_password(login_data["password"]),
                )
            )
            db.flush()
            db.add(UserRole(user_id=uid, role_code=role))
        return uid, bearer(login(client, login_data))

    _, customer = participant("CUSTOMER")
    owner_id, owner = participant("OWNER")
    with sessions.begin() as db:
        venue_id = create_venue(db, owner_id=owner_id, name="Avatar test").id
    inbox = "/api/v1/conversations"
    opened = client.post(inbox, headers=customer, json={"kind": "VENUE", "venueId": str(venue_id)})
    assert opened.status_code == 201
    chat = f"{inbox}/{opened.json()['id']}"
    history = f"{chat}/messages"
    profile = "/api/v1/account/profile"

    def upload(headers, color):
        data = BytesIO()
        Image.new("RGB", (10, 10), color).save(data, format="PNG")
        result = client.post(
            "/api/v1/media?purpose=avatar",
            headers=headers,
            files={"file": ("avatar.png", data.getvalue(), "image/png")},
        )
        assert result.status_code == 201
        url = result.json()["url"]
        assert client.patch(profile, headers=headers, json={"avatarUrl": url}).status_code == 200
        return url, data.getvalue()

    def peer_avatar(viewer):
        (item,) = client.get(inbox, headers=viewer).json()["items"]
        participant = item["otherParticipant"]
        assert client.get(history, headers=viewer).json()["otherParticipant"] == participant
        return participant["avatarUrl"]

    assert peer_avatar(owner) is None
    original, photo = upload(customer, "green")
    first = peer_avatar(owner)
    assert first.startswith(chat + "/avatars/")
    assert client.get(first, headers=owner).content == photo
    assert client.get(first).status_code == 401
    assert client.get(first, headers=outsider).status_code == 404
    assert client.get(original, headers=owner).status_code == 404
    sent = client.post(
        history,
        headers=customer,
        json={"clientMessageId": str(uuid4()), "type": "TEXT", "text": "Hello"},
    )
    assert sent.status_code == 201
    _, updated = upload(customer, "blue")
    assert client.get(first, headers=owner).status_code == 404
    second = peer_avatar(owner)
    assert second != first and client.get(second, headers=owner).content == updated
    _, reply_photo = upload(owner, "red")
    assert client.get(peer_avatar(customer), headers=customer).content == reply_photo
    assert client.patch(profile, headers=customer, json={"avatarUrl": None}).status_code == 200
    assert peer_avatar(owner) is None
    assert client.get(second, headers=owner).status_code == 404
