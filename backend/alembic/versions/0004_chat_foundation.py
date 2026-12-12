"""Create core conversation and message persistence tables."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0004_chat_foundation"
down_revision = "0003_otp_sessions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        # Venue/Booking schemas are not yet present on this branch.
        sa.Column("venue_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("support_requester_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("assigned_admin_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("last_message_seq", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "(kind = 'VENUE' AND venue_id IS NOT NULL AND customer_id IS NOT NULL "
            "AND support_requester_id IS NULL) OR "
            "(kind = 'SUPPORT' AND venue_id IS NULL AND customer_id IS NULL "
            "AND support_requester_id IS NOT NULL)",
            name="ck_conversations_kind_context",
        ),
        sa.CheckConstraint(
            "(assigned_admin_id IS NULL AND assigned_at IS NULL) OR "
            "(assigned_admin_id IS NOT NULL AND assigned_at IS NOT NULL)",
            name="ck_conversations_assignment_pair",
        ),
        sa.CheckConstraint("last_message_seq >= 0", name="ck_conversations_last_message_seq"),
        sa.ForeignKeyConstraint(["customer_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["support_requester_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["assigned_admin_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "uq_conversations_venue_customer",
        "conversations",
        ["venue_id", "customer_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'VENUE'"),
    )
    op.create_index(
        "uq_conversations_support_requester",
        "conversations",
        ["support_requester_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'SUPPORT'"),
    )

    op.create_table(
        "conversation_members",
        sa.Column("conversation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("member_kind", sa.String(length=24), nullable=False),
        sa.Column(
            "joined_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("last_read_seq", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
        sa.CheckConstraint(
            "member_kind IN ('CUSTOMER', 'OWNER', 'SUPPORT_REQUESTER', 'ADMIN')",
            name="ck_conversation_members_member_kind",
        ),
        sa.CheckConstraint("last_read_seq >= 0", name="ck_conversation_members_last_read_seq"),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("conversation_id", "user_id"),
    )
    op.create_index(
        "ix_conversation_members_user_conversation",
        "conversation_members",
        ["user_id", "conversation_id"],
    )

    op.create_table(
        "messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("conversation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sequence", sa.BigInteger(), nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("message_type", sa.String(length=32), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("client_message_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("sequence > 0", name="ck_messages_sequence"),
        sa.CheckConstraint(
            "message_type IN ('TEXT', 'IMAGE', 'SHARE_PRICE_LIST', "
            "'SHARE_AVAILABILITY', 'HOLD_SLOT')",
            name="ck_messages_message_type",
        ),
        sa.CheckConstraint(
            "(message_type = 'TEXT' AND body IS NOT NULL AND length(btrim(body)) > 0) OR "
            "(message_type <> 'TEXT' AND body IS NULL)",
            name="ck_messages_body_by_type",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id", "sender_id"],
            ["conversation_members.conversation_id", "conversation_members.user_id"],
            name="fk_messages_sender_member",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("conversation_id", "sequence", name="uq_messages_conversation_sequence"),
        sa.UniqueConstraint(
            "conversation_id", "sender_id", "client_message_id", name="uq_messages_idempotency"
        ),
    )
    op.create_index(
        "ix_messages_conversation_sequence", "messages", ["conversation_id", "sequence"]
    )

    op.create_table(
        "message_actions",
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("hold_occupancy_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("action_kind", sa.String(length=32), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "action_kind IN ('SHARE_PRICE_LIST', 'SHARE_AVAILABILITY', 'HOLD_SLOT')",
            name="ck_message_actions_action_kind",
        ),
        sa.CheckConstraint(
            "(action_kind = 'HOLD_SLOT' AND hold_occupancy_id IS NOT NULL) OR "
            "(action_kind <> 'HOLD_SLOT' AND hold_occupancy_id IS NULL)",
            name="ck_message_actions_hold_reference",
        ),
        sa.ForeignKeyConstraint(["message_id"], ["messages.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("message_id"),
    )

    op.create_table(
        "message_attachments",
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        # Media schema is not yet present on this branch.
        sa.Column("media_asset_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("position >= 0", name="ck_message_attachments_position"),
        sa.ForeignKeyConstraint(["message_id"], ["messages.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("message_id", "position"),
    )


def downgrade() -> None:
    raise RuntimeError(
        "Chat schema downgrade is intentionally disabled to protect data; "
        "restore a backup or create a forward migration."
    )
