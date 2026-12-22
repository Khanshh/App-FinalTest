import hashlib
from datetime import timedelta
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.identity.models import AuthSession, User
from app.identity.sessions import utc_now
from app.main import create_app
from app.notifications import push
from app.notifications.fcm import Firebase, Message
from app.notifications.models import PushDelivery, PushDevice
from app.notifications.service import create_notification, delete_notification, mark_as_read

DEVICE = "/api/v1/notifications/device"


@pytest.fixture
def devices(test_database_url, monkeypatch):
    engine = create_engine(test_database_url)
    monkeypatch.setattr(push, "configured", lambda: True)
    try:
        with engine.connect() as connection:
            connection.begin()
            with Session(connection, join_transaction_mode="create_savepoint") as db:
                accounts = []
                with db.begin():
                    for _ in range(2):
                        user = User(email=f"{uuid4().hex}@example.test")
                        db.add(user)
                        db.flush()
                        token = uuid4().hex
                        login = AuthSession(
                            user_id=user.id,
                            refresh_token_hash=uuid4().bytes,
                            access_token_hash=hashlib.sha256(token.encode()).digest(),
                            access_expires_at=utc_now() + timedelta(minutes=10),
                            expires_at=utc_now() + timedelta(days=1),
                        )
                        db.add(login)
                        db.flush()
                        accounts.append((user.id, login.id, {"Authorization": f"Bearer {token}"}))
                app = create_app()
                app.dependency_overrides[get_db] = lambda: db
                with TestClient(app) as client:
                    yield client, db, *accounts
    finally:
        engine.dispose()


def notify(db, user):
    return create_notification(
        db, user, notification_type="payment", title="Paid", body="OK", source_event_key="paid"
    )


@pytest.mark.integration
def test_registration_transfer_and_opt_out(devices, monkeypatch):
    client, db, (alice, first, headers), (bob, second, other) = devices
    body = {"token": "phone"}
    assert client.put(DEVICE, headers=headers, json={**body, "userId": str(bob)}).status_code == 422
    db.rollback()
    for _ in range(2):
        assert client.put(DEVICE, headers=headers, json=body).json() == {"registered": True}
    with db.begin():
        notify(db, alice)
        assert db.scalar(select(PushDelivery.session_id)) == first
    assert client.put(DEVICE, headers=other, json=body).status_code == 200
    with db.begin():
        assert db.get(PushDevice, first) is None
        assert db.scalar(select(PushDelivery)) is None
        notify(db, bob)
    assert client.delete(DEVICE, headers=headers).status_code == 204
    with db.begin():
        assert db.scalar(select(PushDelivery.session_id)) == second
    assert client.delete(DEVICE, headers=other).status_code == 204
    assert not push.deliver_one(db, Mock(side_effect=AssertionError))
    monkeypatch.setattr(push, "configured", lambda: False)
    assert client.put(DEVICE, headers=headers, json=body).json() == {"registered": False}


@pytest.mark.integration
def test_rollback_retry_rotation_and_deduplication(devices):
    _, db, (user, login, _), _ = devices
    with db.begin():
        push.register(db, login, "old")
    notify(db, user)
    db.rollback()
    sent = Mock(return_value="retry")
    assert not push.deliver_one(db, sent)
    with db.begin():
        first = notify(db, user)
        assert first.id == notify(db, user).id
        push.register(db, login, "new")
    assert push.deliver_one(db, sent)
    assert sent.call_args.args[0].token == "new"
    assert not push.deliver_one(db, sent)
    with db.begin():
        job = db.scalars(select(PushDelivery)).one()
        assert job.attempts == 1
        job.due_at = utc_now() - timedelta(seconds=1)
    sent.return_value = "unregistered"
    assert push.deliver_one(db, sent)
    assert sent.call_count == 2
    assert db.get(PushDevice, login) is None
    assert db.scalar(select(PushDelivery)) is None


@pytest.mark.integration
@pytest.mark.parametrize("action", ["read", "deleted", "revoked", "expired", "sent"])
def test_check_again_before_delivery(devices, action):
    _, db, (user, login, _), _ = devices
    with db.begin():
        push.register(db, login, "phone")
        item = notify(db, user)
        if action == "read":
            mark_as_read(db, user, item.id)
        if action == "deleted":
            delete_notification(db, user, item.id)
        if action == "revoked":
            db.get(AuthSession, login).revoked_at = utc_now()
        if action == "expired":
            account = db.get(AuthSession, login)
            account.created_at = utc_now() - timedelta(days=2)
            account.expires_at = utc_now() - timedelta(days=1)
    sent = Mock(return_value="sent")
    push.deliver_one(db, sent)
    assert sent.call_count == int(action == "sent")
    assert db.scalar(select(PushDelivery)) is None


def test_fcm_payload_and_invalid_token(monkeypatch):
    credentials = Mock(project_id="demo")
    monkeypatch.setattr(
        "app.notifications.fcm.Credentials.from_service_account_file",
        Mock(return_value=credentials),
    )
    http = Mock()
    monkeypatch.setattr("app.notifications.fcm.AuthorizedSession", Mock(return_value=http))
    firebase = Firebase("unused")
    message = Message(uuid4(), uuid4(), uuid4(), "token", "Paid", "OK")
    assert firebase.send(message) == "sent"
    payload = http.post.call_args.kwargs["json"]["message"]
    assert payload["notification"] == {"title": "Paid", "body": "OK"}
    assert payload["apns"]["payload"]["aps"]["sound"] == "default"
    assert payload["apns"]["headers"]["apns-push-type"] == "alert"
    assert payload["android"]["priority"] == "HIGH"
    assert payload["android"]["notification"]["channel_id"] == "shuttle"
    assert payload["android"]["notification"]["sound"] == "default"
    assert payload["android"]["notification"]["default_vibrate_timings"] is True
    assert payload["data"] == {
        "notificationId": str(message.notification_id),
        "recipientId": str(message.recipient_id),
    }
    response = http.post.return_value
    response.ok = False
    response.status_code = 503
    assert firebase.send(message) == "retry"
    response.status_code = 404
    response.json.return_value = {"error": {"details": [{"errorCode": "UNREGISTERED"}]}}
    assert firebase.send(message) == "unregistered"
