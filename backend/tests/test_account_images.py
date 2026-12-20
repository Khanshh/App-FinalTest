from io import BytesIO
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.account.models import OwnerPaymentQr, UserProfile
from app.core.database import get_db
from app.identity.models import User, UserRole
from app.main import create_app
from app.media.models import MediaAsset


@pytest.mark.integration
def test_avatar_and_owner_qr_upload_persist_with_ownership(
    test_database_url, tmp_path, monkeypatch
):
    monkeypatch.setattr(
        "app.media.storage.get_settings", lambda: SimpleNamespace(media_storage_dir=tmp_path)
    )
    image = BytesIO()
    Image.new("RGB", (16, 16), "green").save(image, format="PNG")
    content = image.getvalue()
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            ids = {role: uuid4() for role in ("CUSTOMER", "OWNER", "ADMIN")}
            with Session(connection, join_transaction_mode="create_savepoint") as seed:
                for role, uid in ids.items():
                    seed.add(User(id=uid, email=f"{uid.hex}@example.test"))
                    seed.flush()
                    seed.add(UserRole(user_id=uid, role_code=role))
                seed.commit()

            def request_db():
                with Session(connection, join_transaction_mode="create_savepoint") as db:
                    yield db

            def current_user(db, token):
                return db.get(User, UUID(token))

            monkeypatch.setattr("app.identity.dependencies.resolve_current_user", current_user)
            monkeypatch.setattr("app.api.routes.account.current_user", current_user)
            app = create_app()
            app.dependency_overrides[get_db] = request_db
            uploaded = {}
            with TestClient(app) as client:
                for role, uid in ids.items():
                    headers = {"Authorization": f"Bearer {uid}"}
                    result = client.post(
                        "/api/v1/media", headers=headers, files={"file": ("photo.png", content)}
                    )
                    assert result.status_code == 201, result.text
                    url = result.json()["url"]
                    uploaded[role] = url
                    saved = client.patch(
                        "/api/v1/account/profile", headers=headers, json={"avatarUrl": url}
                    )
                    assert saved.status_code == 200, saved.text
                    assert (
                        client.get("/api/v1/account/profile", headers=headers).json()["avatarUrl"]
                        == url
                    )
                    assert client.get(url, headers=headers).content == content
                    with Session(connection, join_transaction_mode="create_savepoint") as db:
                        assert db.get(UserProfile, uid).avatar_url == url
                        asset = db.get(MediaAsset, UUID(result.json()["id"]))
                        assert asset.uploaded_by == uid
                        assert (tmp_path / asset.storage_key).read_bytes() == content

                owner_headers = {"Authorization": f"Bearer {ids['OWNER']}"}
                qr = {
                    "bankName": "MB Bank",
                    "accountNumber": "123456789",
                    "accountHolder": "Owner",
                    "qrImageUrl": uploaded["OWNER"],
                    "isDefault": True,
                }
                saved_qr = client.put("/api/v1/owner/payment-qrs", headers=owner_headers, json=qr)
                assert saved_qr.status_code == 200, saved_qr.text
                with Session(connection, join_transaction_mode="create_savepoint") as db:
                    row = db.scalar(
                        select(OwnerPaymentQr).where(OwnerPaymentQr.owner_id == ids["OWNER"])
                    )
                    assert row.qr_image_url == uploaded["OWNER"]
                assert (
                    client.put(
                        "/api/v1/owner/payment-qrs",
                        headers=owner_headers,
                        json={
                            **qr,
                            "id": saved_qr.json()["id"],
                            "qrImageUrl": uploaded["CUSTOMER"],
                        },
                    ).status_code
                    == 422
                )
                assert (
                    client.get("/api/v1/owner/payment-qrs", headers=owner_headers).json()[0][
                        "qrImageUrl"
                    ]
                    == uploaded["OWNER"]
                )
                for role in ("CUSTOMER", "ADMIN"):
                    headers = {"Authorization": f"Bearer {ids[role]}"}
                    assert (
                        client.put(
                            "/api/v1/owner/payment-qrs", headers=headers, json=qr
                        ).status_code
                        == 403
                    )
                    assert client.get(uploaded["OWNER"], headers=headers).status_code == 404
                    for bad_url in (uploaded["OWNER"], f"/api/v1/media/{uuid4()}", "file:///tmp/a"):
                        assert (
                            client.patch(
                                "/api/v1/account/profile",
                                headers=headers,
                                json={"avatarUrl": bad_url},
                            ).status_code
                            == 422
                        )
                    assert (
                        client.get("/api/v1/account/profile", headers=headers).json()["avatarUrl"]
                        == uploaded[role]
                    )
                assert (
                    client.post(
                        "/api/v1/media",
                        headers=owner_headers,
                        files={"file": ("bad.png", b"invalid")},
                    ).status_code
                    == 415
                )
            transaction.rollback()
    finally:
        engine.dispose()
