from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint(
            "(kind = 'VENUE' AND venue_id IS NOT NULL AND customer_id IS NOT NULL "
            "AND support_requester_id IS NULL) OR "
            "(kind = 'SUPPORT' AND venue_id IS NULL AND customer_id IS NULL "
            "AND support_requester_id IS NOT NULL)",
            name="ck_conversations_kind_context",
        ),
        CheckConstraint(
            "(assigned_admin_id IS NULL AND assigned_at IS NULL) OR "
            "(assigned_admin_id IS NOT NULL AND assigned_at IS NOT NULL)",
            name="ck_conversations_assignment_pair",
        ),
        CheckConstraint("last_message_seq >= 0", name="ck_conversations_last_message_seq"),
        Index(
            "uq_conversations_venue_customer",
            "venue_id",
            "customer_id",
            unique=True,
            postgresql_where=text("kind = 'VENUE'"),
        ),
        Index(
            "uq_conversations_support_requester",
            "support_requester_id",
            unique=True,
            postgresql_where=text("kind = 'SUPPORT'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    # Booking schema remains separate; venue ownership is supplied by the Venue module.
    venue_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("venues.id", name="fk_conversations_venue_id", ondelete="RESTRICT")
    )
    customer_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    support_requester_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    assigned_admin_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    last_message_seq: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0")
    )
    last_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"
    __table_args__ = (
        CheckConstraint(
            "member_kind IN ('CUSTOMER', 'OWNER', 'SUPPORT_REQUESTER', 'ADMIN')",
            name="ck_conversation_members_member_kind",
        ),
        CheckConstraint("last_read_seq >= 0", name="ck_conversation_members_last_read_seq"),
        CheckConstraint("cleared_through_seq >= 0", name="ck_conversation_members_cleared_seq"),
        Index("ix_conversation_members_user_conversation", "user_id", "conversation_id"),
    )

    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="RESTRICT"), primary_key=True
    )
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    member_kind: Mapped[str] = mapped_column(String(24), nullable=False)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
    last_read_seq: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    cleared_through_seq: Mapped[int | None] = mapped_column(BigInteger)


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        ForeignKeyConstraint(
            ["conversation_id", "sender_id"],
            ["conversation_members.conversation_id", "conversation_members.user_id"],
            name="fk_messages_sender_member",
            ondelete="RESTRICT",
        ),
        CheckConstraint("sequence > 0", name="ck_messages_sequence"),
        CheckConstraint(
            "message_type IN ('TEXT', 'IMAGE', 'SHARE_PRICE_LIST', "
            "'SHARE_AVAILABILITY', 'HOLD_SLOT')",
            name="ck_messages_message_type",
        ),
        CheckConstraint(
            "(message_type = 'TEXT' AND body IS NOT NULL AND length(btrim(body)) > 0) OR "
            "(message_type <> 'TEXT' AND body IS NULL)",
            name="ck_messages_body_by_type",
        ),
        UniqueConstraint("conversation_id", "sequence", name="uq_messages_conversation_sequence"),
        UniqueConstraint(
            "conversation_id", "sender_id", "client_message_id", name="uq_messages_idempotency"
        ),
        Index("ix_messages_conversation_sequence", "conversation_id", "sequence"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    conversation_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    sequence: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sender_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    message_type: Mapped[str] = mapped_column(String(32), nullable=False)
    body: Mapped[str | None] = mapped_column(Text)
    client_message_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class MessageAction(Base):
    __tablename__ = "message_actions"
    __table_args__ = (
        CheckConstraint(
            "action_kind IN ('SHARE_PRICE_LIST', 'SHARE_AVAILABILITY', 'HOLD_SLOT')",
            name="ck_message_actions_action_kind",
        ),
        CheckConstraint(
            "(action_kind = 'HOLD_SLOT' AND hold_occupancy_id IS NOT NULL) OR "
            "(action_kind <> 'HOLD_SLOT' AND hold_occupancy_id IS NULL)",
            name="ck_message_actions_hold_reference",
        ),
        ForeignKeyConstraint(
            ["message_id"], ["messages.id"], name="fk_message_actions_message", ondelete="RESTRICT"
        ),
    )

    message_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    # Booking and Media references gain FKs when their schemas are available.
    hold_occupancy_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True))
    action_kind: Mapped[str] = mapped_column(String(32), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class MessageAttachment(Base):
    __tablename__ = "message_attachments"
    __table_args__ = (
        CheckConstraint("position >= 0", name="ck_message_attachments_position"),
        UniqueConstraint("media_asset_id", name="uq_message_attachments_media_asset"),
    )

    message_id: Mapped[UUID] = mapped_column(
        ForeignKey("messages.id", ondelete="RESTRICT"), primary_key=True
    )
    position: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    # Media metadata owns the asset; the file bytes stay outside PostgreSQL.
    media_asset_id: Mapped[UUID] = mapped_column(
        ForeignKey("media_assets.id", ondelete="RESTRICT"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
