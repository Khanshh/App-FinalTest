from datetime import UTC, datetime
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.database import get_db
from app.main import app
from app.venue.models import Court, Venue
from app.venue.service import VenueNotFoundError, VenueSearchParams, search_public_venues


def _client_with_fake_db() -> TestClient:
    def fake_db():
        yield MagicMock()

    app.dependency_overrides[get_db] = fake_db
    return TestClient(app)


def _sample_dataset():
    owner_id = uuid4()
    v1_id, v2_id, v3_id = uuid4(), uuid4(), uuid4()
    venues = [
        Venue(
            id=v1_id,
            owner_id=owner_id,
            name="Tân Bình Arena",
            address="120 Cộng Hòa, Tân Bình, TP. HCM",
            contact_phone="0901112222",
            description="Sân thảm Yonex tiêu chuẩn thi đấu",
            amenities="Bãi đỗ xe, Điều hòa, Thuê vợt, Căn tin",
            court_type="INDOOR",
            rating=4.8,
            review_count=124,
            distance_km=1.4,
            available_slots_today=6,
            opening_hour=6,
            closing_hour=22,
        ),
        Venue(
            id=v2_id,
            owner_id=owner_id,
            name="CLB Cầu Lông Hoàng Gia",
            address="45 Lê Văn Sỹ, Quận 3, TP. HCM",
            contact_phone="0903334444",
            description="Sân thoáng mát gần trung tâm",
            amenities="Bãi đỗ xe, Phòng tắm",
            court_type="OUTDOOR",
            rating=4.2,
            review_count=58,
            distance_km=4.8,
            available_slots_today=0,
            opening_hour=5,
            closing_hour=21,
        ),
        Venue(
            id=v3_id,
            owner_id=owner_id,
            name="Sân Cầu Lông Phú Nhuận",
            address="88 Phan Xích Long, Phú Nhuận, TP. HCM",
            contact_phone="0905556666",
            description="Hệ thống 8 sân trong nhà",
            amenities="Bãi đỗ xe, Điều hòa, Wifi",
            court_type="INDOOR",
            rating=4.6,
            review_count=89,
            distance_km=2.9,
            available_slots_today=3,
            opening_hour=6,
            closing_hour=23,
        ),
    ]
    courts = [
        Court(
            id=uuid4(), venue_id=v1_id, name="Sân VIP 1", hourly_price_vnd=130000, is_active=True
        ),
        Court(id=uuid4(), venue_id=v1_id, name="Sân số 2", hourly_price_vnd=110000, is_active=True),
        Court(id=uuid4(), venue_id=v2_id, name="Sân A1", hourly_price_vnd=80000, is_active=True),
        Court(id=uuid4(), venue_id=v3_id, name="Sân số 1", hourly_price_vnd=95000, is_active=True),
    ]
    return venues, courts


def _fake_db_with_dataset():
    venues, courts = _sample_dataset()
    for court in courts:
        court.opening_hour, court.closing_hour = 6, 22
    db = MagicMock()
    db.execute.side_effect = [
        [(venue.id, venue.rating, venue.review_count) for venue in venues],
        [],
    ]
    db.scalars.side_effect = [
        MagicMock(all=MagicMock(return_value=venues)),
        MagicMock(all=MagicMock(return_value=courts)),
    ]
    return db


def test_search_matches_court_name_and_address():
    by_court = search_public_venues(_fake_db_with_dataset(), VenueSearchParams(q="Sân VIP 1"))
    assert by_court.totalElements == 1
    assert by_court.items[0].name == "Tân Bình Arena"
    assert by_court.items[0].matchedCourtNames == ["Sân VIP 1"]

    by_addr = search_public_venues(_fake_db_with_dataset(), VenueSearchParams(q="Phan Xích Long"))
    assert by_addr.totalElements == 1
    assert by_addr.items[0].name == "Sân Cầu Lông Phú Nhuận"


@patch("app.venue.service.utc_now", return_value=datetime(2026, 1, 1, 0, tzinfo=UTC))
def test_combined_filters_and_sorting(_clock):
    result = search_public_venues(
        _fake_db_with_dataset(),
        VenueSearchParams(
            max_distance_km=3.5,
            min_price_vnd=90000,
            max_price_vnd=140000,
            min_rating=4.5,
            court_type="INDOOR",
            amenities=("Bãi đỗ xe", "Điều hòa"),
            available_only=True,
            sort="price_asc",
        ),
    )
    assert result.totalElements == 2
    assert [item.name for item in result.items] == ["Sân Cầu Lông Phú Nhuận", "Tân Bình Arena"]

    by_distance = search_public_venues(
        _fake_db_with_dataset(), VenueSearchParams(sort="distance_asc")
    )
    assert [item.name for item in by_distance.items] == [
        "Tân Bình Arena",
        "Sân Cầu Lông Phú Nhuận",
        "CLB Cầu Lông Hoàng Gia",
    ]


def test_list_venues_rejects_invalid_price_range():
    client = _client_with_fake_db()
    try:
        res = client.get("/api/v1/venues?minPriceVnd=200000&maxPriceVnd=100000")
        assert res.status_code == 400
        assert res.headers["content-type"].startswith("application/problem+json")
        assert res.json()["code"] == "VALIDATION_ERROR"
    finally:
        app.dependency_overrides.clear()


def test_venue_detail_not_found_returns_404():
    client = _client_with_fake_db()
    try:
        with patch("app.api.routes.venues.get_public_venue_detail", side_effect=VenueNotFoundError):
            res = client.get(f"/api/v1/venues/{uuid4()}")
        assert res.status_code == 404
        assert res.json()["code"] == "RESOURCE_NOT_FOUND"
    finally:
        app.dependency_overrides.clear()
