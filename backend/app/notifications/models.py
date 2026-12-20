from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint("title ~ '[^[:space:]]'", name="ck_notifications_title"),
        CheckConstraint("body ~ '[^[:space:]]'", name="ck_notifications_body"),
        CheckConstraint(
            "(target_kind IS NULL) = (target_id IS NULL)", name="ck_notifications_target_pair"
        ),
        CheckConstraint(
            "read_at IS NULL OR read_at >= created_at", name="ck_notifications_read_at"
        ),
        Index("ix_notifications_inbox", "recipient_id", text("created_at DESC"), text("id DESC")),
        Index(
            "ix_notifications_unread",
            "recipient_id",
            text("created_at DESC"),
            text("id DESC"),
            postgresql_where=text("read_at IS NULL"),
        ),
        Index(
            "uq_notifications_recipient_event",
            "recipient_id",
            "source_event_key",
            unique=True,
            postgresql_where=text("source_event_key IS NOT NULL"),
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    recipient_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    type: Mapped[str] = mapped_column(String(64))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    target_kind: Mapped[str | None] = mapped_column(String(64))
    target_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    source_event_key: Mapped[str | None] = mapped_column(String(200))


class PushDevice(Base):
    __tablename__ = "push_devices"

    session_id: Mapped[UUID] = mapped_column(
        ForeignKey("auth_sessions.id", ondelete="CASCADE"), primary_key=True
    )
    token: Mapped[str] = mapped_column(String(2048), unique=True)


class PushDelivery(Base):
    __tablename__ = "push_deliveries"
    __table_args__ = (Index("ix_push_deliveries_due", "due_at"),)

    session_id: Mapped[UUID] = mapped_column(
        ForeignKey("push_devices.session_id", ondelete="CASCADE"), primary_key=True
    )
    notification_id: Mapped[UUID] = mapped_column(
        ForeignKey("notifications.id", ondelete="CASCADE"), primary_key=True
    )
    attempts: Mapped[int] = mapped_column(server_default=text("0"))
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
