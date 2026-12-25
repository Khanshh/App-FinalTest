import hashlib
from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import uuid4

import av
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.booking.models import Booking, BookingSlot
from app.core.config import get_settings
from app.core.database import get_db
from app.identity.models import AuthSession, User
from app.identity.sessions import utc_now
from app.main import create_app
from app.media.models import MediaAsset
from app.reviews.models import Review
from app.venue.models import Court, Venue


@pytest.mark.integration
def test_my_bookings_tabs_counts_and_ownership(test_database_url, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "media_storage_dir", tmp_path)
    engine = create_engine(test_database_url)
    try:
        with (
            engine.connect() as connection,
            connection.begin() as transaction,
            Session(connection, join_transaction_mode="create_savepoint") as db,
        ):

            def add(model, **values):
                obj = model(**values)
                db.add(obj)
                db.flush()
                return obj.id

            customer = add(User, full_name="An", email=f"{uuid4()}@gmail.com")
            other = add(User, email=f"{uuid4()}@gmail.com")
            token = uuid4().hex
            expires = datetime.now(UTC) + timedelta(hours=1)
            add(
                AuthSession,
                user_id=customer,
                refresh_token_hash=uuid4().bytes,
                access_token_hash=hashlib.sha256(token.encode()).digest(),
                access_expires_at=expires,
                expires_at=expires,
            )
            venue = add(Venue, owner_id=other, name="Test arena")
            other_token = uuid4().hex
            add(
                AuthSession,
                user_id=other,
                refresh_token_hash=uuid4().bytes,
                access_token_hash=hashlib.sha256(other_token.encode()).digest(),
                access_expires_at=expires,
                expires_at=expires,
            )
            court = add(Court, venue_id=venue, name="Court 2", hourly_price_vnd=100000)
            now = datetime(2025, 5, 5, 12, tzinfo=UTC)

            def book(status, end_offset, user=customer):
                end = now + timedelta(seconds=end_offset)
                return add(
                    Booking,
                    booking_code=uuid4().hex,
                    customer_id=user,
                    court_id=court,
                    start_at=end - timedelta(hours=1),
                    end_at=end,
                    status=status,
                    cancelled_at=now if status == "CANCELLED" else None,
                )

            ongoing = book("CONFIRMED", 1)
            db.add(
                BookingSlot(
                    booking_id=ongoing,
                    court_id=court,
                    starts_at=now - timedelta(hours=1),
                    ends_at=now + timedelta(seconds=1),
                    hourly_price_vnd=100000,
                )
            )
            eligible = book("CONFIRMED", 0)
            unpaid = book("PENDING_PAYMENT", -1)
            reviewed = book("CONFIRMED", -2)
            review = add(Review, booking_id=reviewed, author_id=customer, rating=4, comment="Good")
            cancelled = book("CANCELLED", 3600)
            foreign_booking = book("CONFIRMED", -5, other)
            foreign_asset = add(
                MediaAsset,
                uploaded_by=other,
                storage_key=uuid4().hex,
                mime_type="image/png",
                size_bytes=88,
            )
            app = create_app()
            app.dependency_overrides[get_db] = lambda: db
            app.dependency_overrides[utc_now] = lambda: now
            with TestClient(app) as client:
                path = "/api/v1/me/bookings"
                assert client.get(path).status_code == 401
                client.headers["Authorization"] = f"Bearer {token}"

                def fetch(**params):
                    result = client.get(path, params=params)
                    assert result.status_code == 200
                    assert result.headers["Cache-Control"] == "no-store"
                    return result.json()

                upcoming = fetch()
                detail = client.get(f"{path}/{ongoing}")
                assert detail.status_code == 200
                assert detail.json()["bookingCode"] == upcoming["items"][0]["bookingCode"]
                assert detail.json()["venueName"] == "Test arena"
                assert detail.json()["canCancel"] is True
                assert client.get(f"{path}/{foreign_booking}").status_code == 404
                assert [r["id"] for r in upcoming["items"]] == [str(ongoing)]
                assert upcoming["pendingReviewCount"] == 1
                past = fetch(tab="past")
                assert past["totalElements"] == 3
                assert [r["id"] for r in past["items"]] == list(
                    map(str, [eligible, unpaid, reviewed])
                )
                assert [r["canReview"] for r in past["items"]] == [True, False, False]
                assert past["items"][1]["status"] == "PENDING_PAYMENT"
                assert past["items"][1]["canResumePayment"] is False
                assert past["items"][2]["review"] == {
                    "id": str(review),
                    "rating": 4,
                    "comment": "Good",
                }
                pending = fetch(tab="past", reviewStatus="pending")
                assert pending["totalElements"] == 1
                assert pending["items"][0]["venueName"] == "Test arena"
                assert pending["items"][0]["courtName"] == "Court 2"
                assert fetch(tab="past", page=1, size=1)["items"] == [past["items"][1]]
                empty = fetch(tab="past", page=3, size=1)
                assert (
                    empty["items"] == []
                    and empty["totalElements"] == 3
                    and empty["pendingReviewCount"] == 1
                )
                assert [r["id"] for r in fetch(tab="cancelled")["items"]] == [str(cancelled)]
                for params in [{"reviewStatus": "pending"}, {"tab": "invalid"}, {"size": 0}]:
                    invalid = client.get(path, params=params)
                    assert invalid.status_code == 422
                    assert invalid.headers["content-type"] == "application/problem+json"

                review_path = f"{path}/{eligible}/review"
                assert client.get(review_path).status_code == 404
                for unavailable in (cancelled, ongoing, unpaid, reviewed):
                    assert (
                        client.post(f"{path}/{unavailable}/review", json={"rating": 5}).status_code
                        == 409
                    )
                assert (
                    client.post(f"{path}/{foreign_booking}/review", json={"rating": 5}).status_code
                    == 404
                )
                for body in (
                    {"rating": 0},
                    {"rating": 3, "comment": "a" * 501},
                    {"rating": 4, "mediaIds": [str(foreign_asset)]},
                    {"rating": 3, "tagIds": [str(uuid4())]},
                    {"rating": 2, "mediaIds": [str(uuid4()) for _ in range(6)]},
                ):
                    assert client.post(review_path, json=body).status_code == 422
                tags = client.get("/api/v1/review-tags").json()
                assert any(t["label"] == "Đèn sáng tốt" for t in tags)
                png = BytesIO()
                Image.new("RGB", (8, 8)).save(png, format="PNG")
                mp4 = BytesIO()
                with av.open(mp4, "w", format="mp4") as container:
                    stream = container.add_stream("mpeg4", rate=1)
                    stream.width = stream.height = 16
                    for packet in stream.encode(av.VideoFrame(16, 16, "yuv420p")):
                        container.mux(packet)
                    for packet in stream.encode():
                        container.mux(packet)

                def upload(data):
                    return client.post(
                        "/api/v1/media",
                        files={"file": ("upload", data, "application/octet-stream")},
                    )

                assert upload(mp4.getvalue()[:32]).status_code == 400
                for contents, limit in (
                    (png.getvalue(), 5 * 1024**2),
                    (mp4.getvalue(), 30 * 1024**2),
                ):
                    rejected = upload(contents.ljust(limit + 1, b"\0"))
                    assert rejected.status_code == 413
                    assert rejected.json()["code"] == "FILE_TOO_LARGE"
                files = []
                for contents in (mp4.getvalue(), *([png.getvalue()] * 4)):
                    uploaded = upload(contents)
                    assert uploaded.status_code == 201, uploaded.text
                    files.append(uploaded.json())
                    assert client.get(files[-1]["url"]).content == contents
                body = {
                    "rating": 5,
                    "isAnonymous": True,
                    "comment": "Sân tốt",
                    "tagIds": [tags[0]["id"]],
                    "mediaIds": [f["id"] for f in files],
                }
                submitted = client.post(review_path, json=body)
                assert submitted.status_code == 201, submitted.text
                result = submitted.json()
                assert result["tags"] == [tags[0]] and result["media"] == files
                assert result["isAnonymous"] and result["comment"] == body["comment"]
                assert client.get(review_path).json() == result
                public = f"/api/v1/venues/{venue}/reviews"
                assert client.get(public).status_code == 404
                site = db.get(Venue, venue)
                site.address, site.contact_phone = "Test", "0900000000"
                site.opening_hour, site.closing_hour = 6, 22
                db.flush()
                client.headers.pop("Authorization")
                listing = client.get(public, params={"size": 1}).json()
                assert listing["totalElements"] == 2
                second = client.get(public, params={"size": 1, "page": 1}).json()
                items = listing["items"] + second["items"]
                anonymous = next(item for item in items if item["rating"] == 5)
                assert anonymous["authorName"] is None and anonymous["tags"] == [tags[0]]
                assert anonymous["courtName"] == "Court 2"
                assert anonymous["attachments"] == [
                    {"position": i, "mimeType": f["mimeType"]} for i, f in enumerate(files, 1)
                ]
                attachment = f"{public}/{anonymous['id']}/attachments"
                assert client.get(f"{attachment}/1").content == mp4.getvalue()
                assert client.get(f"{attachment}/2").content == png.getvalue()
                assert client.get(f"{public}/{review}/attachments/1").status_code == 404
                assert client.get(f"{attachment}/6").status_code == 422
                assert client.get(files[0]["url"]).status_code == 401
                site.address = None
                db.flush()
                assert client.get(f"{attachment}/1").status_code == 404
                site.address = "Test"
                db.flush()
                assert next(item for item in items if item["rating"] == 4)["authorName"] == "An"
                assert all("bookingId" not in item and "media" not in item for item in items)
                client.headers["Authorization"] = f"Bearer {token}"
                assert client.post(review_path, json=body).status_code == 409
                assert fetch(tab="past", reviewStatus="pending")["pendingReviewCount"] == 0
                client.headers["Authorization"] = f"Bearer {other_token}"
                assert [r["id"] for r in fetch(tab="past")["items"]] == [str(foreign_booking)]
                assert client.get(review_path).status_code == 404
                assert client.post(review_path, json=body).status_code == 404
                assert client.get(files[0]["url"]).status_code == 404
                assert client.post(f"{path}/{ongoing}/cancel").status_code == 404

                client.headers["Authorization"] = f"Bearer {token}"
                cancellation = client.post(f"{path}/{ongoing}/cancel")
                assert cancellation.status_code == 200
                assert cancellation.json()["status"] == "CANCELLED"
                assert db.get(BookingSlot, ongoing).released_at == now
                assert client.post(f"{path}/{ongoing}/cancel").status_code == 409
                assert fetch()["items"] == []
                assert {r["id"] for r in fetch(tab="cancelled")["items"]} == {
                    str(cancelled),
                    str(ongoing),
                }
            transaction.rollback()
    finally:
        engine.dispose()


def test_cancel_booking_moves_from_upcoming_to_cancelled():
    from datetime import UTC, datetime
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    from app.booking.router import cancel_my_booking
    from app.core.problems import ApiProblem
    from app.identity.models import User

    now = datetime(2026, 12, 16, 12, 0, tzinfo=UTC)
    booking_id = uuid4()
    db = MagicMock()
    booking = SimpleNamespace(
        id=booking_id, status="CONFIRMED", cancelled_at=None, idempotency_key=None
    )
    db.scalar.return_value = booking
    detail = {
        "bookingCode": "B1",
        "venueId": uuid4(),
        "venueName": "A",
        "address": None,
        "contactPhone": None,
        "courtName": "S1",
        "startAt": now,
        "endAt": now + timedelta(hours=1),
        "status": "CANCELLED",
        "canCancel": False,
    }
    db.execute.return_value.mappings.return_value.one_or_none.return_value = detail
    user = User(id=uuid4(), email="a@gmail.com")
    result = cancel_my_booking(booking_id, user, db, now)
    assert booking.status == "CANCELLED" and booking.cancelled_at == now
    assert result.status == "CANCELLED"
    db.commit.assert_called_once()
    with pytest.raises(ApiProblem) as exc:
        cancel_my_booking(booking_id, user, db, now)
    assert exc.value.status == 409
