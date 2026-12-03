from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.identity.models import User
from app.notifications.models import Notification


@pytest.mark.integration
def test_notifications_inbox_and_integrity(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with Session(engine) as session:
            # Closing the uncommitted session rolls back both recipients and their inboxes.
            recipient, other = [User(email=f"{uuid4().hex}@example.test") for _ in range(2)]
            session.add_all([recipient, other])
            session.flush()

            content = {"type": "test", "title": "Title", "body": "Body"}
            first = Notification(recipient_id=recipient.id, source_event_key="test:1", **content)
            session.add(first)
            session.flush()
            assert first.read_at is None
            assert first.created_at.tzinfo is not None

            second = Notification(
                recipient_id=recipient.id,
                target_kind="test",
                target_id=uuid4(),
                created_at=first.created_at,
                **content,
            )
            read = Notification(
                recipient_id=recipient.id,
                created_at=first.created_at,
                read_at=first.created_at,
                **content,
            )
            session.add_all(
                [
                    second,
                    read,
                    Notification(recipient_id=other.id, source_event_key="test:1", **content),
                ]
            )
            session.flush()
            invalid = [
                {"recipient_id": uuid4()},
                {"title": " \t"},
                {"body": "\n"},
                {"target_kind": "test"},
                {"target_id": uuid4()},
                {
                    "created_at": first.created_at,
                    "read_at": first.created_at - timedelta(seconds=1),
                },
                {"source_event_key": "test:1"},
            ]
            for overrides in invalid:
                values = {**content, "recipient_id": recipient.id, **overrides}
                with pytest.raises(IntegrityError), session.begin_nested():
                    session.add(Notification(**values))
                    session.flush()

            with pytest.raises(IntegrityError), session.begin_nested():
                session.execute(delete(User).where(User.id == recipient.id))
    finally:
        engine.dispose()
