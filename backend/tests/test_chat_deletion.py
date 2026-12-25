from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.database import get_db
from app.identity.models import User, UserRole
from app.identity.otp import hash_password
from app.main import create_app
from app.media.models import MediaAsset
from app.notifications import push
from app.venue.models import Court
from app.venue.service import create_venue

CONVERSATIONS = "/api/v1/conversations"


def test_chat_deletion_endpoints_require_authentication():
    conversation = f"{CONVERSATIONS}/{uuid4()}"
    with TestClient(create_app()) as client:
        assert client.delete(conversation, params={"throughSequence": 0}).status_code == 401
        assert client.delete(f"{conversation}/messages/{uuid4()}").status_code == 401


@pytest.mark.integration
def test_chat_deletion_preserves_other_member_and_recalls_only_sender_message(
    test_database_url, tmp_path, monkeypatch
):
    image_path = tmp_path / "photo.png"
    image_path.write_bytes(b"chat-test-asset")
    monkeypatch.setattr("app.media.service.asset_path", lambda _: image_path)
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            connection.begin()
            customer, owner, outsider, asset_id = (uuid4() for _ in range(4))
            with (
                Session(connection, join_transaction_mode="create_savepoint") as seed,
                seed.begin(),
            ):
                seed.add_all(
                    [
                        User(id=uid, email=f"{uid.hex}@example.test")
                        for uid in (customer, owner, outsider)
                    ]
                )
                seed.flush()
                seed.add(UserRole(user_id=customer, role_code="CUSTOMER"))
                venue_id = create_venue(seed, owner_id=owner, name="Chat test venue").id
                seed.add_all(UserRole(user_id=uid, role_code="OWNER") for uid in (owner, outsider))
                court = Court(venue_id=venue_id, name="Chat court", hourly_price_vnd=100000)
                seed.add(court)
                seed.flush()
                booking_id = uuid4()
                now = datetime.now(UTC)
                seed.add(
                    Booking(
                        id=booking_id,
                        customer_id=customer,
                        court_id=court.id,
                        status="CONFIRMED",
                        booking_code=booking_id.hex,
                        start_at=now,
                        end_at=now + timedelta(hours=1),
                    )
                )
                seed.add(
                    MediaAsset(
                        id=asset_id,
                        uploaded_by=customer,
                        storage_key="test",
                        mime_type="image/png",
                        size_bytes=image_path.stat().st_size,
                    )
                )

            def request_db():
                with Session(connection, join_transaction_mode="create_savepoint") as session:
                    yield session

            def current_user(db: Session, token: str) -> User:
                user = db.get(User, UUID(token))
                assert user is not None
                return user

            def actor(uid: UUID) -> dict[str, str]:
                return {"Authorization": f"Bearer {uid}"}

            app = create_app()
            app.dependency_overrides[get_db] = request_db
            monkeypatch.setattr("app.identity.dependencies.resolve_current_user", current_user)
            monkeypatch.setattr(
                "app.notifications.router.current_session",
                lambda db, token: SimpleNamespace(user_id=UUID(token), id=uuid4()),
            )
            with TestClient(app) as client:
                customer_headers = actor(customer)
                owner_headers = actor(owner)
                request = {"kind": "VENUE", "venueId": str(venue_id), "bookingId": str(booking_id)}
                assert (
                    client.post(CONVERSATIONS, headers=actor(outsider), json=request).status_code
                    == 404
                )
                assert (
                    client.post(CONVERSATIONS, headers=customer_headers, json=request).status_code
                    == 404
                )
                owner_chat = client.post(CONVERSATIONS, headers=owner_headers, json=request)
                assert owner_chat.status_code == 201
                opened = client.post(
                    CONVERSATIONS,
                    headers=customer_headers,
                    json={
                        "kind": "VENUE",
                        "venueId": str(venue_id),
                    },
                )
                assert opened.status_code == 200 and opened.json() == owner_chat.json()
                chat = f"{CONVERSATIONS}/{opened.json()['id']}"
                history = f"{chat}/messages"
                asset = f"/api/v1/media/{asset_id}"
                payload = {
                    "clientMessageId": str(uuid4()),
                    "type": "IMAGE",
                    "mediaAssetIds": [str(asset_id)],
                }
                sent = client.post(history, json=payload, headers=customer_headers)
                assert sent.status_code == 201
                assert (
                    client.post(history, json=payload, headers=customer_headers).status_code == 200
                )
                inbox = "/api/v1/notifications"
                notices = client.get(inbox, headers=owner_headers).json()["items"]
                assert len(notices) == 1
                assert notices[0]["targetKind"] == "conversation"
                assert notices[0]["targetId"] == opened.json()["id"]
                assert notices[0]["readAt"] is None
                assert client.get(inbox, headers=customer_headers).json()["items"] == []
                assert client.get(inbox, headers=actor(outsider)).json()["items"] == []
                sent_item = sent.json()
                owner_inbox = client.get(
                    CONVERSATIONS, params={"box": "owner"}, headers=owner_headers
                )
                assert owner_inbox.status_code == 200
                (owner_item,) = owner_inbox.json()["items"]
                assert owner_item["id"] == opened.json()["id"]
                assert owner_item["lastMessage"]["id"] == sent_item["id"]
                assert owner_item["needsReply"] is True
                for headers in (customer_headers, actor(outsider)):
                    wrong_inbox = client.get(
                        CONVERSATIONS, params={"box": "owner"}, headers=headers
                    )
                    assert wrong_inbox.status_code == 200
                    assert wrong_inbox.json()["items"] == []
                item_url = f"{history}/{sent_item['id']}"
                cutoff = {"throughSequence": sent_item["sequence"]}
                assert client.get(asset, headers=owner_headers).status_code == 200
                assert client.delete(item_url, headers=owner_headers).status_code == 403
                assert client.delete(item_url, headers=actor(outsider)).status_code == 404
                assert (
                    client.delete(chat, params=cutoff, headers=actor(outsider)).status_code == 404
                )
                assert client.get(history, headers=actor(outsider)).status_code == 404

                assert client.delete(chat, params=cutoff, headers=owner_headers).status_code == 204
                assert client.get(inbox, headers=owner_headers).json()["items"][0]["readAt"]
                assert client.get(CONVERSATIONS, headers=owner_headers).json()["totalElements"] == 0
                assert client.get(history, headers=owner_headers).json()["items"] == []
                assert client.get(asset, headers=owner_headers).status_code == 404
                assert client.get(asset, headers=customer_headers).status_code == 200

                assert client.delete(item_url, headers=customer_headers).status_code == 204
                assert client.get(inbox, headers=owner_headers).json()["items"] == []
                assert client.delete(item_url, headers=customer_headers).status_code == 204
                assert client.get(asset, headers=customer_headers).status_code == 404
                replay = client.post(history, json=payload, headers=customer_headers)
                assert replay.status_code == 200
                assert replay.json()["id"] == sent_item["id"]
                assert replay.json()["attachments"] == []
                assert replay.json()["deletedAt"]
                customer_inbox = client.get(CONVERSATIONS, headers=customer_headers).json()["items"]
                assert customer_inbox[0]["lastMessage"]["preview"] == "Tin nhắn đã được thu hồi"

                new_message = client.post(
                    history,
                    headers=customer_headers,
                    json={
                        "clientMessageId": str(uuid4()),
                        "type": "TEXT",
                        "text": "New message",
                    },
                )
                assert new_message.status_code == 201
                assert client.delete(chat, params=cutoff, headers=owner_headers).status_code == 204
                owner_inbox = client.get(CONVERSATIONS, headers=owner_headers).json()["items"]
                assert owner_inbox[0]["unreadCount"] == 1
                owner_history = client.get(history, headers=owner_headers).json()
                assert [item["id"] for item in owner_history["items"]] == [new_message.json()["id"]]
                assert not owner_history["hasMoreBefore"]
                assert len(client.get(history, headers=customer_headers).json()["items"]) == 2
    finally:
        engine.dispose()


@pytest.mark.integration
def test_support_reuses_conversation_and_requires_admin_claim_before_reply(
    test_database_url, monkeypatch
):
    monkeypatch.setattr(push, "configured", lambda: True)
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection, connection.begin() as transaction:
            roles = {"requester": "CUSTOMER", "admin": "ADMIN", "other_admin": "ADMIN"}
            accounts = {
                name: {"email": f"{uuid4().hex}@gmail.com", "password": uuid4().hex}
                for name in roles
            }
            with (
                Session(connection, join_transaction_mode="create_savepoint") as seed,
                seed.begin(),
            ):
                for name, credentials in accounts.items():
                    user = User(
                        id=uuid4(),
                        email=credentials["email"],
                        password_hash=hash_password(credentials["password"]),
                    )
                    seed.add(user)
                    seed.flush()
                    seed.add(UserRole(user_id=user.id, role_code=roles[name]))

            def request_db():
                with Session(connection, join_transaction_mode="create_savepoint") as session:
                    yield session

            app = create_app()
            app.dependency_overrides[get_db] = request_db
            with TestClient(app) as client:
                headers = {}
                for name, credentials in accounts.items():
                    result = client.post("/api/v1/auth/login", json=credentials)
                    assert result.status_code == 200
                    headers[name] = {"Authorization": f"Bearer {result.json()['accessToken']}"}

                requester = headers["requester"]
                registered = client.put(
                    "/api/v1/notifications/device", headers=requester, json={"token": "test-device"}
                )
                assert registered.json() == {"registered": True}
                admin = headers["admin"]
                other_admin = headers["other_admin"]
                create = client.post(CONVERSATIONS, headers=requester, json={"kind": "SUPPORT"})
                assert create.status_code == 201
                convo = create.json()
                duplicate = client.post(CONVERSATIONS, headers=requester, json={"kind": "SUPPORT"})
                assert duplicate.status_code == 200
                assert duplicate.json() == convo

                chat = f"{CONVERSATIONS}/{convo['id']}"
                messages = f"{chat}/messages"
                queue = {"box": "support"}
                assert client.get(CONVERSATIONS, headers=requester, params=queue).status_code == 403
                items = client.get(CONVERSATIONS, headers=admin, params=queue).json()["items"]
                assert any(
                    item["id"] == convo["id"] and item["supportAssignment"] == "UNASSIGNED"
                    for item in items
                )
                customer_message = {
                    "clientMessageId": str(uuid4()),
                    "type": "TEXT",
                    "text": "Hello",
                }
                reply = {"clientMessageId": str(uuid4()), "type": "TEXT", "text": "Support reply"}
                assert (
                    client.post(messages, headers=requester, json=customer_message).status_code
                    == 201
                )
                assert client.post(messages, headers=admin, json=reply).status_code == 404
                assert client.post(f"{chat}/claim", headers=admin).status_code == 200
                assert client.post(f"{chat}/claim", headers=other_admin).status_code == 409
                assert client.get(messages, headers=other_admin).status_code == 404
                sent = client.post(messages, headers=admin, json=reply)
                assert sent.status_code == 201
                alerts = client.get("/api/v1/notifications", headers=requester).json()["items"]
                assert len(alerts) == 1 and alerts[0]["targetId"] == convo["id"]
                assert "Support reply" not in alerts[0]["body"]
                send = Mock(return_value="sent")
                with Session(connection, join_transaction_mode="create_savepoint") as worker:
                    assert push.deliver_one(worker, send)
                    assert not push.deliver_one(worker, send)
                delivered = send.call_args.args[0]
                assert (
                    delivered.token == "test-device"
                    and str(delivered.notification_id) == alerts[0]["id"]
                )
                later = client.post(
                    messages,
                    headers=admin,
                    json={**reply, "clientMessageId": str(uuid4()), "text": "Second reply"},
                )
                assert later.status_code == 201
                read = client.patch(
                    f"{chat}/read",
                    headers=requester,
                    json={"lastReadSequence": sent.json()["sequence"]},
                )
                assert read.json()["unreadCount"] == 1
                assert (
                    client.get("/api/v1/notifications/unread-count", headers=requester).json()[
                        "unreadCount"
                    ]
                    == 1
                )
                history = client.get(messages, headers=requester).json()["items"]
                assert [message["text"] for message in history] == [
                    "Hello",
                    "Support reply",
                    "Second reply",
                ]

            transaction.rollback()
    finally:
        engine.dispose()
