"""Register FCM devices by login and queue inbox deliveries."""

import sqlalchemy as sa

from alembic import op

revision = "0016_notification_push"
down_revision = "0015_owner_checkout"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "push_devices",
        sa.Column(
            "session_id",
            sa.Uuid(),
            sa.ForeignKey("auth_sessions.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("token", sa.String(2048), nullable=False, unique=True),
    )
    op.create_table(
        "push_deliveries",
        sa.Column(
            "session_id",
            sa.Uuid(),
            sa.ForeignKey("push_devices.session_id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "notification_id",
            sa.Uuid(),
            sa.ForeignKey("notifications.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "due_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index("ix_push_deliveries_due", "push_deliveries", ["due_at"])


def downgrade() -> None:
    op.drop_table("push_deliveries")
    op.drop_table("push_devices")
