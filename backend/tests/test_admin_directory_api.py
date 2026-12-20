from datetime import UTC, datetime
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.admin_directory.schemas import (
    AdminOwnerDetailResponse,
    AdminOwnerFacilityDto,
    AdminOwnerListResponse,
    AdminOwnerSummaryDto,
    AdminSummaryResponse,
    AdminUserDetailResponse,
    AdminUserListResponse,
    AdminUserStatsDto,
    AdminUserSummaryDto,
)
from app.admin_directory.service import AdminDirectoryError
from app.api.admin_auth import AdminIdentity, require_admin
from app.core.database import get_db
from app.main import create_app


def _make_admin_client():
    app = create_app()
    admin_id = uuid4()
    app.dependency_overrides[require_admin] = lambda: AdminIdentity(
        user_id=admin_id, email="admin@shuttle.vn", roles=["ADMIN"]
    )
    app.dependency_overrides[get_db] = lambda: MagicMock()
    return TestClient(app)


def test_directory_endpoints_require_admin_auth():
    client = TestClient(create_app())
    uid = uuid4()
    assert client.get("/api/v1/admin/summary").status_code == 401
    assert client.get("/api/v1/admin/revenue").status_code == 401
    assert client.get("/api/v1/admin/owners").status_code == 401
    assert client.get(f"/api/v1/admin/owners/{uid}").status_code == 401
    assert client.get("/api/v1/admin/users").status_code == 401
    assert client.get(f"/api/v1/admin/users/{uid}").status_code == 401


def test_admin_summary_and_owners():
    client = _make_admin_client()
    owner_id = uuid4()
    venue_id = uuid4()
    now = datetime.now(UTC)

    with patch(
        "app.api.routes.admin.get_admin_summary",
        return_value=AdminSummaryResponse(
            pendingApplicationsCount=3,
            approvedApplicationsCount=12,
            ownersCount=6,
            usersCount=18,
        ),
    ):
        res = client.get("/api/v1/admin/summary")
        assert res.status_code == 200
        assert res.json() == {
            "pendingApplicationsCount": 3,
            "approvedApplicationsCount": 12,
            "ownersCount": 6,
            "usersCount": 18,
        }

    with patch(
        "app.api.routes.admin.list_owners",
        return_value=AdminOwnerListResponse(
            total=1,
            items=[
                AdminOwnerSummaryDto(
                    id=owner_id,
                    name="Nguyễn Minh",
                    email="minh@mail.com",
                    phone="0912345678",
                    facilityCount=2,
                )
            ],
        ),
    ) as mock_list:
        res = client.get("/api/v1/admin/owners?q=Minh")
        assert res.status_code == 200
        mock_list.assert_called_once()
        assert res.json()["items"][0]["facilityCount"] == 2

    with patch(
        "app.api.routes.admin.get_owner_detail",
        return_value=AdminOwnerDetailResponse(
            id=owner_id,
            name="Nguyễn Minh",
            email="minh@mail.com",
            phone="0912345678",
            approvedByEmail="admin@shuttle.vn",
            approvedAt=now,
            facilities=[
                AdminOwnerFacilityDto(
                    id=venue_id,
                    name="Tân Bình Arena",
                    address="145 Trường Chinh",
                    isInitial=True,
                    visible=True,
                )
            ],
        ),
    ):
        res = client.get(f"/api/v1/admin/owners/{owner_id}")
        assert res.status_code == 200
        assert res.json()["facilities"][0]["isInitial"] is True


def test_admin_users_and_not_found():
    client = _make_admin_client()
    user_id = uuid4()
    now = datetime.now(UTC)

    with patch(
        "app.api.routes.admin.list_users",
        return_value=AdminUserListResponse(
            total=1,
            items=[
                AdminUserSummaryDto(
                    id=user_id,
                    name="Trần Hà",
                    email="ha@mail.com",
                    phone="0938221470",
                    roles=["CUSTOMER"],
                    isOwner=False,
                    bookingCount=0,
                )
            ],
        ),
    ):
        res = client.get("/api/v1/admin/users")
        assert res.status_code == 200
        assert res.json()["items"][0]["isOwner"] is False

    with patch(
        "app.api.routes.admin.get_user_detail",
        return_value=AdminUserDetailResponse(
            id=user_id,
            name="Trần Hà",
            email="ha@mail.com",
            phone="0938221470",
            roles=["CUSTOMER"],
            joinedAt=now,
            accountStatus="Đang hoạt động",
            ownerApplicationStatus=None,
            stats=AdminUserStatsDto(bookings=0, hours=0, cancellations=0),
            recentBookings=[],
        ),
    ):
        res = client.get(f"/api/v1/admin/users/{user_id}")
        assert res.status_code == 200
        assert res.json()["accountStatus"] == "Đang hoạt động"

    with patch(
        "app.api.routes.admin.get_user_detail",
        side_effect=AdminDirectoryError(404, "USER_NOT_FOUND", "Không tìm thấy người dùng."),
    ):
        res = client.get(f"/api/v1/admin/users/{user_id}")
        assert res.status_code == 404
        assert res.headers["content-type"].startswith("application/problem+json")
        assert res.json()["code"] == "USER_NOT_FOUND"
