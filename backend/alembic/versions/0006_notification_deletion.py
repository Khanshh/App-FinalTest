"""Keep deleted inbox items for event deduplication."""

import sqlalchemy as sa

from alembic import op

revision = "0006_notification_deletion"
down_revision = "0005_password_auth"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notifications", sa.Column("deleted_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    raise RuntimeError("Use a reviewed forward migration to preserve deletion history.")
