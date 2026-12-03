"""Create the in-app notifications inbox."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0003_notifications"
down_revision = "0002_identity_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "recipient_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("type", sa.String(64), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("target_kind", sa.String(64)),
        sa.Column("target_id", postgresql.UUID(as_uuid=True)),
        sa.Column("read_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("source_event_key", sa.String(200)),
        sa.CheckConstraint("title ~ '[^[:space:]]'", name="ck_notifications_title"),
        sa.CheckConstraint("body ~ '[^[:space:]]'", name="ck_notifications_body"),
        sa.CheckConstraint(
            "(target_kind IS NULL) = (target_id IS NULL)", name="ck_notifications_target_pair"
        ),
        sa.CheckConstraint(
            "read_at IS NULL OR read_at >= created_at", name="ck_notifications_read_at"
        ),
    )
    inbox_order = ["recipient_id", sa.text("created_at DESC"), sa.text("id DESC")]
    op.create_index("ix_notifications_inbox", "notifications", inbox_order)
    op.create_index(
        "ix_notifications_unread",
        "notifications",
        inbox_order,
        postgresql_where=sa.text("read_at IS NULL"),
    )
    op.create_index(
        "uq_notifications_recipient_event",
        "notifications",
        ["recipient_id", "source_event_key"],
        unique=True,
        postgresql_where=sa.text("source_event_key IS NOT NULL"),
    )


def downgrade() -> None:
    raise RuntimeError("Downgrade would delete notifications. Use a reviewed forward migration.")
