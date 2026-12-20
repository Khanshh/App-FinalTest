import hashlib
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.identity.models import AuthSession, User
from app.identity.sessions import InvalidSession
from app.main import create_app
from app.notifications.router import authenticated_recipient_id
from app.notifications.service import create_notification

INBOX = "/api/v1/notifications"


def test_inbox_requires_authentication(monkeypatch):
    def invalid(*_):
        raise InvalidSession

    monkeypatch.setattr("app.notifications.router.current_session", invalid)
    app = create_app()
    app.dependency_overrides[get_db] = lambda: None
    with TestClient(app) as client:
        for method, path in [
            ("GET", INBOX),
            ("PUT", f"{INBOX}/device"),
            ("DELETE", f"{INBOX}/device"),
            ("GET", f"{INBOX}/unread-count"),
            ("PATCH", f"{INBOX}/{uuid4()}/read"),
            ("PATCH", f"{INBOX}/read-all"),
            ("DELETE", f"{INBOX}/{uuid4()}"),
        ]:
            for headers in [{}, {"Authorization": "Bearer unverified"}]:
                response = client.request(
                    method, path, headers=headers, params={"user_id": str(uuid4())}
                )
                assert response.status_code == 401
                assert response.headers["www-authenticate"] == "Bearer"
                assert response.headers.get("cache-control") == "no-store"
                assert response.headers["content-type"] == "application/problem+json"
                assert response.json()["code"] == "AUTHENTICATION_REQUIRED"


def test_swagger_exposes_protected_inbox_operations():
    with TestClient(create_app()) as client:
        docs = client.get("/docs")
        assert docs.status_code == 200 and "/openapi.json" in docs.text
        spec = client.get("/openapi.json").json()
    routes = {path: set(ops) for path, ops in spec["paths"].items() if path.startswith(INBOX)}
    assert routes == {
        INBOX: {"get"},
        f"{INBOX}/device": {"put", "delete"},
        f"{INBOX}/unread-count": {"get"},
        f"{INBOX}/{{notificationId}}/read": {"patch"},
        f"{INBOX}/read-all": {"patch"},
        f"{INBOX}/{{notificationId}}": {"delete"},
    }
    for path, methods in routes.items():
        for method in methods:
            operation = spec["paths"][path][method]
            (bearer,) = operation["security"][0]
            assert spec["components"]["securitySchemes"][bearer]["scheme"] == "bearer"
            assert "application/problem+json" in operation["responses"]["401"]["content"]
            if method == "delete":
                assert "204" in operation["responses"]
            else:
                assert "application/json" in operation["responses"]["200"]["content"]


@pytest.fixture
def inbox_api(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            # Request commits release their savepoints. Closing the connection rolls back all fixtures.
            connection.begin()

            def request_db():
                with Session(connection, join_transaction_mode="create_savepoint") as session:
                    yield session

            alice, bob, empty = uuid4(), uuid4(), uuid4()
            with (
                Session(connection, join_transaction_mode="create_savepoint") as seed,
                seed.begin(),
            ):
                seed.add_all(
                    [User(id=uid, email=f"{uid.hex}@example.test") for uid in (alice, bob, empty)]
                )
                seed.flush()

                def notify(uid, title):
                    return create_notification(
                        seed, uid, notification_type="test", title=title, body="Body"
                    )

                older = notify(alice, "Older")
                older.created_at -= timedelta(days=1)
                latest = notify(alice, "Latest").id
                foreign = notify(bob, "Private").id
            app = create_app()
            app.dependency_overrides[get_db] = request_db
            app.dependency_overrides[authenticated_recipient_id] = lambda: alice
            with TestClient(app) as client:
                yield client, bob, empty, str(latest), str(foreign)
    finally:
        engine.dispose()


@pytest.mark.integration
def test_inbox_pages_and_empty_state(inbox_api):
    client, bob, empty, latest, _ = inbox_api
    result = client.get(INBOX, params={"size": 1, "user_id": str(bob)})
    assert result.status_code == 200
    assert result.headers.get("cache-control") == "no-store"
    page = result.json()
    (item,) = page["items"]
    assert (page["page"], page["size"], page["totalElements"]) == (0, 1, 2)
    assert item["id"] == latest and item["readAt"] is None
    assert item["createdAt"].endswith("Z")
    assert set(item) == {
        "id",
        "type",
        "title",
        "body",
        "targetKind",
        "targetId",
        "createdAt",
        "readAt",
    }
    assert client.get(INBOX, params={"page": 1, "size": 1}).json()["items"][0]["title"] == "Older"
    assert client.get(INBOX, params={"page": 2, "size": 1}).json()["items"] == []
    client.app.dependency_overrides[authenticated_recipient_id] = lambda: empty
    assert client.get(INBOX).json() == {"items": [], "page": 0, "size": 20, "totalElements": 0}
    assert client.get(f"{INBOX}/unread-count").json() == {"unreadCount": 0}
    for params in [{"page": -1}, {"size": 0}, {"size": 101}]:
        error = client.get(INBOX, params=params)
        assert error.status_code == 422 and error.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.integration
def test_reads_persist_and_are_private(inbox_api):
    client, bob, _, latest, foreign = inbox_api
    count = f"{INBOX}/unread-count"
    assert client.get(count).json() == {"unreadCount": 2}
    for item_id in [foreign, str(uuid4())]:
        error = client.patch(f"{INBOX}/{item_id}/read", params={"recipient_id": str(bob)})
        assert (
            error.status_code == 404 and error.headers["content-type"] == "application/problem+json"
        )
        assert error.json()["code"] == "RESOURCE_NOT_FOUND"
        assert error.headers.get("cache-control") == "no-store"
        assert error.json()["detail"] == "Notification not found."
        UUID(error.json()["requestId"])
    read_url = f"{INBOX}/{latest}/read"
    first = client.patch(read_url)
    assert first.status_code == 200 and first.json()["readAt"] is not None
    assert client.get(count).json() == {"unreadCount": 1}
    assert client.patch(f"{INBOX}/read-all", json={"user_id": str(bob)}).json() == {
        "updatedCount": 1
    }
    assert client.patch(f"{INBOX}/read-all").json() == {"updatedCount": 0}
    assert client.patch(read_url).json()["readAt"] == first.json()["readAt"]
    assert client.get(count).json() == {"unreadCount": 0}
    client.app.dependency_overrides[authenticated_recipient_id] = lambda: bob
    assert client.get(count).json() == {"unreadCount": 1}
    (only,) = client.get(INBOX).json()["items"]
    assert only["id"] == foreign and only["readAt"] is None


@pytest.mark.integration
def test_delete_is_scoped_and_keeps_other_inboxes(inbox_api):
    client, bob, _, latest, foreign = inbox_api
    assert client.delete(f"{INBOX}/{foreign}").status_code == 404
    assert client.delete(f"{INBOX}/{uuid4()}").status_code == 404
    response = client.delete(f"{INBOX}/{latest}")
    assert response.status_code == 204 and response.content == b""
    assert response.headers["cache-control"] == "no-store"
    assert client.delete(f"{INBOX}/{latest}").status_code == 404
    assert client.patch(f"{INBOX}/{latest}/read").status_code == 404
    assert client.get(f"{INBOX}/unread-count").json() == {"unreadCount": 1}
    assert client.get(INBOX).json()["totalElements"] == 1
    client.app.dependency_overrides[authenticated_recipient_id] = lambda: bob
    assert client.get(INBOX).json()["items"][0]["id"] == foreign


@pytest.mark.integration
def test_real_access_token_authentication_and_revocation(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            connection.begin()

            def request_db():
                with Session(connection, join_transaction_mode="create_savepoint") as session:
                    yield session

            user_id, other_id = uuid4(), uuid4()
            now = datetime.now(UTC)
            token = "test-access-token"
            other_token = "another-access-token"
            with (
                Session(connection, join_transaction_mode="create_savepoint") as seed,
                seed.begin(),
            ):
                seed.add_all(
                    [
                        User(id=user_id, email=f"{user_id.hex}@example.test"),
                        User(id=other_id, email=f"{other_id.hex}@example.test"),
                    ]
                )
                seed.flush()
                seed.add(
                    AuthSession(
                        user_id=user_id,
                        refresh_token_hash=hashlib.sha256(b"test-refresh-token").digest(),
                        access_token_hash=hashlib.sha256(token.encode()).digest(),
                        access_expires_at=now + timedelta(minutes=5),
                        expires_at=now + timedelta(hours=1),
                    )
                )
                seed.add(
                    AuthSession(
                        user_id=other_id,
                        refresh_token_hash=hashlib.sha256(b"other-refresh-token").digest(),
                        access_token_hash=hashlib.sha256(other_token.encode()).digest(),
                        access_expires_at=now + timedelta(minutes=5),
                        expires_at=now + timedelta(hours=1),
                    )
                )
                notification = create_notification(
                    seed, user_id, notification_type="test", title="Title", body="Body"
                )
                notification_id = notification.id
            app = create_app()
            app.dependency_overrides[get_db] = request_db
            with TestClient(app) as client:
                headers = {"Authorization": f"Bearer {token}"}
                assert client.get(INBOX, headers=headers).json()["totalElements"] == 1
                other_headers = {"Authorization": f"Bearer {other_token}"}
                assert client.get(INBOX, headers=other_headers).json()["items"] == []
                assert (
                    client.delete(f"{INBOX}/{notification_id}", headers=other_headers).status_code
                    == 404
                )
                assert (
                    client.patch(
                        f"{INBOX}/{notification_id}/read", headers=other_headers
                    ).status_code
                    == 404
                )
                with (
                    Session(connection, join_transaction_mode="create_savepoint") as db,
                    db.begin(),
                ):
                    db.query(AuthSession).filter_by(
                        user_id=user_id
                    ).one().revoked_at = datetime.now(UTC)
                assert client.get(INBOX, headers=headers).status_code == 401
    finally:
        engine.dispose()
