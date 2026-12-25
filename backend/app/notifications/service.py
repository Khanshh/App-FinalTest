"""Inbox operations share the calling service's session and commit or roll back with it."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import Select, Update, func, select, true, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, aliased

from app.notifications.models import Notification
from app.notifications.push import enqueue


@dataclass
class NotificationPage:
    items: list[Notification]
    page: int
    size: int
    total_elements: int


def create_notification(
    session: Session,
    recipient_id: UUID,
    *,
    notification_type: str,
    title: str,
    body: str,
    target_kind: str | None = None,
    target_id: UUID | None = None,
    source_event_key: str | None = None,
) -> Notification:
    """A retry with the same recipient and event key returns the original notification."""
    statement = (
        insert(Notification)
        .values(
            recipient_id=recipient_id,
            type=notification_type,
            title=title,
            body=body,
            target_kind=target_kind,
            target_id=target_id,
            source_event_key=source_event_key,
        )
        .on_conflict_do_nothing(
            index_elements=[Notification.recipient_id, Notification.source_event_key],
            index_where=Notification.source_event_key.is_not(None),
        )
        .returning(Notification)
    )
    created = session.scalar(statement)
    if created is not None:
        enqueue(session, created)
        return created

    existing = select(Notification).where(
        Notification.recipient_id == recipient_id, Notification.source_event_key == source_event_key
    )
    return session.scalars(existing.execution_options(populate_existing=True)).one()


def get_notifications(
    session: Session, recipient_id: UUID, *, page: int = 0, size: int = 20
) -> NotificationPage:
    if page < 0 or not 1 <= size <= 100:
        raise ValueError("page must be nonnegative and size must be between 1 and 100")

    recipient = (Notification.recipient_id == recipient_id) & Notification.deleted_at.is_(None)
    total = (
        select(func.count().label("total")).select_from(Notification).where(recipient).subquery()
    )
    page_rows = (
        select(Notification)
        .where(recipient)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(min(page * size, 2**63 - 1))  # PostgreSQL OFFSET accepts a signed bigint.
        .limit(size)
        .subquery()
    )
    item = aliased(Notification, page_rows)
    # One statement shares a snapshot. The left join retains the total even for an empty page.
    statement = (
        select(total.c.total, item)
        .select_from(total.outerjoin(page_rows, true()))
        .order_by(item.created_at.desc(), item.id.desc())
        .execution_options(populate_existing=True)
    )
    rows = session.execute(statement).all()
    items = [notification for _, notification in rows if notification is not None]
    return NotificationPage(items, page, size, rows[0].total)


def get_unread_count(session: Session, recipient_id: UUID) -> int:
    statement = (
        select(func.count())
        .select_from(Notification)
        .where(
            Notification.recipient_id == recipient_id,
            Notification.read_at.is_(None),
            Notification.deleted_at.is_(None),
        )
    )
    return session.execute(statement).scalar_one()


def _mark_unread_as_read(recipient_id: UUID) -> Update:
    return (
        update(Notification)
        .where(
            Notification.recipient_id == recipient_id,
            Notification.read_at.is_(None),
            Notification.deleted_at.is_(None),
        )
        .values(read_at=func.statement_timestamp())
    )


def mark_as_read(
    session: Session, recipient_id: UUID, notification_id: UUID
) -> Notification | None:
    """Return the read notification, or None if it is absent from this inbox."""
    session.execute(_mark_unread_as_read(recipient_id).where(Notification.id == notification_id))
    statement = select(Notification).where(
        Notification.recipient_id == recipient_id,
        Notification.id == notification_id,
        Notification.read_at.is_not(None),
        Notification.deleted_at.is_(None),
    )
    return session.scalar(statement.execution_options(populate_existing=True))


def mark_all_as_read(session: Session, recipient_id: UUID) -> int:
    """Return the number of previously unread notifications marked by this call."""
    return session.execute(_mark_unread_as_read(recipient_id)).rowcount


def delete_notification(session: Session, recipient_id: UUID, notification_id: UUID) -> bool:
    """Hide an owned notification, retaining its source-event deduplication key."""
    statement = (
        update(Notification)
        .where(
            Notification.recipient_id == recipient_id,
            Notification.id == notification_id,
            Notification.deleted_at.is_(None),
        )
        .values(deleted_at=func.statement_timestamp())
        .returning(Notification.id)
    )
    return session.scalar(statement) is not None


def read_conversation_notifications(
    session: Session, recipient_id: UUID, conversation_id: UUID, event_keys: Select
) -> None:
    session.execute(
        _mark_unread_as_read(recipient_id).where(
            Notification.target_kind == "conversation",
            Notification.target_id == conversation_id,
            Notification.source_event_key.in_(event_keys),
        )
    )


def withdraw_event(session: Session, event_key: str) -> None:
    session.execute(
        update(Notification)
        .where(Notification.source_event_key == event_key, Notification.deleted_at.is_(None))
        .values(deleted_at=func.statement_timestamp())
    )
