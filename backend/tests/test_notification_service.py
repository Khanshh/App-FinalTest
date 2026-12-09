from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, delete, event
from sqlalchemy.orm import Session

from app.identity.models import User
from app.notifications.models import Notification
from app.notifications.service import (
    create_notification,
    delete_notification,
    get_notifications,
    get_unread_count,
    mark_all_as_read,
    mark_as_read,
)

pytestmark = pytest.mark.integration
CONTENT = {"notification_type": "test", "title": "Title", "body": "Body"}


@pytest.fixture
def engine(test_database_url):
    db = create_engine(test_database_url)
    try:
        yield db
    finally:
        db.dispose()


@pytest.fixture
def inboxes(engine):
    with Session(engine) as session:
        alice = User(email=f"{uuid4().hex}@example.test")
        bob = User(email=f"{uuid4().hex}@example.test")
        session.add_all([alice, bob])
        session.flush()
        yield session, alice.id, bob.id


def test_event_key_and_caller_rollback(inboxes):
    session, alice, bob = inboxes
    target = uuid4()
    first = create_notification(
        session, alice, source_event_key="test:1", target_kind="test", target_id=target, **CONTENT
    )
    retry = create_notification(
        session, alice, source_event_key="test:1", **{**CONTENT, "title": "Changed"}
    )
    other = create_notification(session, bob, source_event_key="test:1", **CONTENT)
    assert (retry.id, retry.title, retry.target_id) == (first.id, "Title", target)
    assert other.id != first.id
    for _ in range(2):
        create_notification(session, alice, **CONTENT)
    assert get_unread_count(session, alice) == 3

    session.rollback()
    assert get_notifications(session, alice).total_elements == 0
    assert get_unread_count(session, bob) == 0


def test_pages_are_ordered_and_scoped(inboxes):
    session, alice, bob = inboxes
    assert get_notifications(session, alice).items == []
    older = create_notification(session, alice, **CONTENT)
    one = create_notification(session, alice, **CONTENT)
    two = create_notification(session, alice, **CONTENT)
    create_notification(session, bob, **CONTENT)
    # The database default now() gives one and two the same transaction timestamp.
    older.created_at -= timedelta(days=1)
    page = get_notifications(session, alice, size=2)
    assert (page.page, page.size, page.total_elements) == (0, 2, 3)
    assert [item.id for item in page.items] == sorted([one.id, two.id], reverse=True)
    assert get_notifications(session, alice, page=1, size=2).items == [older]
    beyond = get_notifications(session, alice, page=2, size=2)
    assert beyond.items == [] and beyond.total_elements == 3
    for page_number, size in [(-1, 20), (0, 0), (0, 101)]:
        with pytest.raises(ValueError):
            get_notifications(session, alice, page=page_number, size=size)


def test_mark_read_is_idempotent_and_private(inboxes):
    session, alice, bob = inboxes
    first = create_notification(session, alice, **CONTENT)
    second = create_notification(session, alice, **CONTENT)
    other = create_notification(session, bob, **CONTENT)
    assert mark_as_read(session, alice, other.id) is None
    assert mark_as_read(session, alice, uuid4()) is None

    marked = mark_as_read(session, alice, first.id)
    first_read_at = marked.read_at
    assert first_read_at is not None and first_read_at >= first.created_at
    assert get_unread_count(session, alice) == 1
    assert mark_as_read(session, alice, first.id).read_at == first_read_at
    assert mark_all_as_read(session, alice) == 1
    assert mark_all_as_read(session, alice) == 0
    assert get_unread_count(session, alice) == 0
    assert mark_as_read(session, alice, first.id).read_at == first_read_at
    assert mark_as_read(session, alice, second.id).read_at is not None
    assert get_unread_count(session, bob) == 1
    assert get_notifications(session, bob).items[0].read_at is None


def test_deleted_event_is_not_recreated_on_retry(inboxes):
    session, alice, bob = inboxes
    notification = create_notification(session, alice, source_event_key="event:1", **CONTENT)
    assert not delete_notification(session, bob, notification.id)
    assert delete_notification(session, alice, notification.id)
    assert not delete_notification(session, alice, notification.id)
    assert get_notifications(session, alice).total_elements == 0
    assert get_unread_count(session, alice) == 0
    assert mark_all_as_read(session, alice) == 0
    assert mark_as_read(session, alice, notification.id) is None
    retry = create_notification(session, alice, source_event_key="event:1", **CONTENT)
    assert retry.id == notification.id
    assert get_notifications(session, alice).total_elements == 0


@pytest.fixture
def committed_recipient(engine):
    recipient_id = uuid4()
    with Session(engine) as session, session.begin():
        session.add(User(id=recipient_id, email=f"{recipient_id.hex}@example.test"))
    try:
        yield recipient_id
    finally:
        with Session(engine) as session, session.begin():
            session.execute(delete(Notification).where(Notification.recipient_id == recipient_id))
            session.execute(delete(User).where(User.id == recipient_id))


def test_page_total_and_items_share_a_snapshot(engine, committed_recipient):
    with Session(engine) as writer, writer.begin():
        create_notification(writer, committed_recipient, **CONTENT)

    def deliver_after_first_query(*_):
        with Session(engine) as writer, writer.begin():
            create_notification(writer, committed_recipient, **CONTENT)

    with Session(engine) as reader:
        event.listen(
            reader.connection(), "after_cursor_execute", deliver_after_first_query, once=True
        )
        page = get_notifications(reader, committed_recipient)
        assert page.total_elements == len(page.items) == 1
        assert get_unread_count(reader, committed_recipient) == 2


def test_concurrent_event_retries_share_one_notification(engine, committed_recipient):

    start = Barrier(2, timeout=10)

    def deliver():
        with Session(engine) as session, session.begin():
            start.wait()
            return create_notification(
                session, committed_recipient, source_event_key="test:1", **CONTENT
            ).id

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(deliver)
        second = pool.submit(deliver)
        assert first.result() == second.result()
    with Session(engine) as session:
        assert get_unread_count(session, committed_recipient) == 1
