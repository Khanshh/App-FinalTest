from datetime import UTC, datetime
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.api.admin_auth import AdminIdentity, require_admin
from app.core.database import get_db
from app.main import create_app
from app.ownerapplication.schemas import (
    ApplicationDetailResponse,
    ApplicationDocumentDto,
    ApplicationListResponse,
    ApplicationSummaryDto,
    ApproveApplicationResponse,
    RejectApplicationResponse,
)
from app.ownerapplication.service import OwnerApplicationError


def _make_admin_client():
    app = create_app()
    admin_id = uuid4()
    app.dependency_overrides[require_admin] = lambda: AdminIdentity(
        user_id=admin_id, email="admin@shuttle.vn", roles=["ADMIN"]
    )
    app.dependency_overrides[get_db] = lambda: MagicMock()
    return TestClient(app), admin_id


def test_applications_endpoints_require_admin_auth():
    app = create_app()
    client = TestClient(app)
    app_id = uuid4()
    assert client.get("/api/v1/admin/applications").status_code == 401
    assert client.get(f"/api/v1/admin/applications/{app_id}").status_code == 401
    assert client.post(f"/api/v1/admin/applications/{app_id}/approve").status_code == 401
    assert (
        client.post(f"/api/v1/admin/applications/{app_id}/reject", json={"reason": "x"}).status_code
        == 401
    )


def test_list_and_detail_applications():
    client, _ = _make_admin_client()
    app_id = uuid4()
    user_id = uuid4()
    doc_id = uuid4()
    now = datetime.now(UTC)

    sample_summary = ApplicationSummaryDto(
        id=app_id,
        applicantUserId=user_id,
        applicantName="Nguyễn Minh",
        applicantPhone="0912 345 678",
        applicantEmail="minh.nguyen@mail.com",
        facilityName="Tân Bình Arena",
        facilityAddress="145 Trường Chinh, Q.12",
        status="PENDING",
        rejectionReason=None,
        reviewerEmail=None,
        submittedAt=now,
        reviewedAt=None,
    )

    with patch(
        "app.api.routes.admin.list_applications",
        return_value=ApplicationListResponse(pending=[sample_summary], processed=[]),
    ):
        res = client.get("/api/v1/admin/applications")
        assert res.status_code == 200
        body = res.json()
        assert len(body["pending"]) == 1
        assert body["pending"][0]["applicantName"] == "Nguyễn Minh"

    sample_detail = ApplicationDetailResponse(
        id=app_id,
        applicantUserId=user_id,
        applicantName="Nguyễn Minh",
        applicantPhone="0912 345 678",
        applicantEmail="minh.nguyen@mail.com",
        reviewerEmail=None,
        facilityName="Tân Bình Arena",
        facilityAddress="145 Trường Chinh, Q.12",
        facilityDescription="Sân cầu lông trong nhà, 6 sân thảm Yonex.",
        facilityCourtType="INDOOR",
        facilityPhotoCount=2,
        status="PENDING",
        rejectionReason=None,
        approvedVenueId=None,
        submittedAt=now,
        reviewedAt=None,
        documents=[
            ApplicationDocumentDto(
                id=doc_id,
                docType="CCCD_FRONT",
                title="CCCD · Mặt trước",
                fileMeta="JPG · 1.2 MB",
                fileUrl=None,
                viewedByAdmin=False,
            )
        ],
        reviews=[],
    )

    with patch("app.api.routes.admin.get_application_detail", return_value=sample_detail):
        res = client.get(f"/api/v1/admin/applications/{app_id}")
        assert res.status_code == 200
        assert res.json()["facilityName"] == "Tân Bình Arena"
        assert res.json()["documents"][0]["docType"] == "CCCD_FRONT"


def test_approve_reject_and_problem_details():
    client, _ = _make_admin_client()
    app_id = uuid4()
    user_id = uuid4()
    venue_id = uuid4()
    now = datetime.now(UTC)

    with patch(
        "app.api.routes.admin.approve_application",
        return_value=ApproveApplicationResponse(
            applicationId=app_id,
            status="APPROVED",
            applicantUserId=user_id,
            applicantName="Nguyễn Minh",
            venueId=venue_id,
            facilityName="Tân Bình Arena",
            reviewerEmail="admin@shuttle.vn",
            reviewedAt=now,
        ),
    ):
        res = client.post(f"/api/v1/admin/applications/{app_id}/approve")
        assert res.status_code == 200
        assert res.json()["status"] == "APPROVED"
        assert res.json()["venueId"] == str(venue_id)

    with patch(
        "app.api.routes.admin.reject_application",
        return_value=RejectApplicationResponse(
            applicationId=app_id,
            status="REJECTED",
            reason="Thiếu thông tin cơ sở",
            reviewerEmail="admin@shuttle.vn",
            reviewedAt=now,
        ),
    ):
        res = client.post(
            f"/api/v1/admin/applications/{app_id}/reject",
            json={"reason": "Thiếu thông tin cơ sở"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "REJECTED"
        assert res.json()["reason"] == "Thiếu thông tin cơ sở"

    with patch(
        "app.api.routes.admin.approve_application",
        side_effect=OwnerApplicationError(
            409, "APPLICATION_ALREADY_PROCESSED", "Hồ sơ này đã được xử lý trước đó."
        ),
    ):
        res = client.post(f"/api/v1/admin/applications/{app_id}/approve")
        assert res.status_code == 409
        assert res.headers["content-type"].startswith("application/problem+json")
        assert res.json()["code"] == "APPLICATION_ALREADY_PROCESSED"
