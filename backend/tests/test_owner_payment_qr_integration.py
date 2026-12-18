from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID, uuid4

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, event, select, update
from sqlalchemy.orm import Session

from app.account.models import OwnerPaymentQr, OwnerPromotion
from app.core.database import get_db
from app.identity.models import AuthSession, User, UserRole
from app.main import create_app

pytestmark = pytest.mark.integration
QR_URL = "/api/v1/owner/payment-qrs"
QR_BODY = {
    "bankName": "MB Bank",
    "accountNumber": "123456789",
    "accountHolder": "owner example",
    "isDefault": True,
}


@pytest.fixture
def owner_qr_api(test_database_url):
    engine = create_engine(test_database_url)
    identities = []
    now = datetime.now(UTC)
    with Session(engine) as db, db.begin():
        for role in ("OWNER", "OWNER", "CUSTOMER"):
            user_id = uuid4()
            token = token_urlsafe(32)
            identities.append((user_id, {"Authorization": f"Bearer {token}"}))
            db.add(User(id=user_id, email=f"{user_id}@gmail.com"))
            db.flush()
            db.add(UserRole(user_id=user_id, role_code=role))
            db.add(
                AuthSession(
                    user_id=user_id,
                    access_token_hash=sha256(token.encode()).digest(),
                    refresh_token_hash=sha256(token_urlsafe(32).encode()).digest(),
                    access_expires_at=now + timedelta(hours=1),
                    created_at=now,
                    expires_at=now + timedelta(hours=2),
                )
            )

    def test_db(request: Request):
        with Session(engine, expire_on_commit=False) as db:
            fail_for = request.headers.get("X-Test-Fail-Commit")
            if fail_for:
                # Let the service flush normally, then provoke the existing PostgreSQL check
                # on the same transaction before it can commit the new default QR.
                def fail_commit(session):
                    session.execute(
                        update(OwnerPaymentQr)
                        .where(OwnerPaymentQr.owner_id == UUID(fail_for))
                        .values(account_number="")
                    )

                event.listen(db, "before_commit", fail_commit)
            yield db

    app = create_app()
    app.dependency_overrides[get_db] = test_db
    try:
        with TestClient(app) as client:
            yield client, engine, identities
    finally:
        ids = [user_id for user_id, _ in identities]
        with Session(engine) as db, db.begin():
            db.execute(delete(OwnerPromotion).where(OwnerPromotion.owner_id.in_(ids)))
            db.execute(delete(OwnerPaymentQr).where(OwnerPaymentQr.owner_id.in_(ids)))
            db.execute(delete(AuthSession).where(AuthSession.user_id.in_(ids)))
            db.execute(delete(UserRole).where(UserRole.user_id.in_(ids)))
            db.execute(delete(User).where(User.id.in_(ids)))
        engine.dispose()


def test_owner_qr_create_update_read_and_isolate_by_owner(owner_qr_api):
    client, engine, ((owner_id, owner), (_, other_owner), (_, customer)) = owner_qr_api
    assert client.get(QR_URL, headers=owner).json() == []
    assert client.get(QR_URL).status_code == 401
    assert client.get(QR_URL, headers=customer).status_code == 403
    assert client.put(QR_URL, headers=customer, json=QR_BODY).status_code == 403

    created = client.put(QR_URL, headers=owner, json=QR_BODY)
    assert created.status_code == 200
    first = created.json()
    first_id = UUID(first["id"])
    assert first["accountHolder"] == "OWNER EXAMPLE"

    other = client.put(QR_URL, headers=other_owner, json={**QR_BODY, "accountNumber": "987654321"})
    assert other.status_code == 200
    assert client.get(QR_URL, headers=other_owner).json() == [other.json()]
    assert client.get(QR_URL, headers=owner).json() == [first]
    denied = client.put(QR_URL, headers=other_owner, json={**QR_BODY, "id": first["id"]})
    assert denied.status_code == 404
    assert client.get(QR_URL, headers=other_owner).json() == [other.json()]

    updated = client.put(
        QR_URL,
        headers=owner,
        json={**QR_BODY, "id": first["id"], "accountNumber": "123456780"},
    )
    assert updated.status_code == 200
    assert updated.json()["id"] == first["id"]
    assert client.get(QR_URL, headers=owner).json() == [updated.json()]
    with Session(engine) as db:
        qr = db.get(OwnerPaymentQr, first_id)
        assert qr.owner_id == owner_id
        assert qr.account_number == "123456780"
        assert qr.is_default


def test_owner_qr_commit_failure_rolls_back_new_record_and_previous_default(owner_qr_api):
    client, engine, ((owner_id, owner), *_) = owner_qr_api
    created = client.put(QR_URL, headers=owner, json=QR_BODY)
    assert created.status_code == 200

    failed = client.put(
        QR_URL,
        headers={**owner, "X-Test-Fail-Commit": str(owner_id)},
        json={**QR_BODY, "accountNumber": "555555555"},
    )
    assert failed.status_code == 503
    assert failed.json()["code"] == "ACCOUNT_UNAVAILABLE"
    assert client.get(QR_URL, headers=owner).json() == [created.json()]

    retry = client.put(QR_URL, headers=owner, json={**QR_BODY, "accountNumber": "555555555"})
    assert retry.status_code == 200
    with Session(engine) as db:
        rows = db.scalars(select(OwnerPaymentQr).where(OwnerPaymentQr.owner_id == owner_id)).all()
        assert {row.account_number: row.is_default for row in rows} == {
            QR_BODY["accountNumber"]: False,
            "555555555": True,
        }


def test_customer_catalog_hides_drafts_and_owner_statistics(owner_qr_api):
    client, _, ((_, owner), _, (_, customer)) = owner_qr_api
    url = "/api/v1/promotions"
    assert client.get(url).status_code == 401
    assert client.get("/api/v1/owner/promotions", headers=customer).status_code == 403
    ids = {}
    for status in ("DRAFT", "ACTIVE", "UPCOMING", "ENDED"):
        res = client.post(
            "/api/v1/owner/promotions",
            headers=owner,
            json={
                "title": status,
                "discountType": "PERCENT",
                "discountValue": "10",
                "venueName": "Test",
                "courtScope": "1",
                "timeWindow": "10:00-11:00",
                "totalQuantity": 10,
                "status": status,
                "startDate": "2026-01-01",
                "endDate": "2026-12-31",
            },
        )
        assert res.status_code == 201, res.text
        ids[status] = res.json()["id"]
    catalog = {item["id"]: item for item in client.get(url, headers=customer).json()}
    assert ids["DRAFT"] not in catalog
    for status in ("ACTIVE", "UPCOMING", "ENDED"):
        item = catalog[ids[status]]
        assert item["remaining"] == 10
        assert not {"updatedAt", "ownerId", "usedCount", "totalQuantity"} & item.keys()
