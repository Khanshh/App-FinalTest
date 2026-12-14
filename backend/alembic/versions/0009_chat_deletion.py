"""Track per-member chat deletion and sender recall."""

import sqlalchemy as sa

from alembic import op

revision = "0009_chat_deletion"
down_revision = "0008_merge_venue_chat"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("conversation_members", sa.Column("cleared_through_seq", sa.BigInteger()))
    op.create_check_constraint(
        "ck_conversation_members_cleared_seq", "conversation_members", "cleared_through_seq >= 0"
    )
    op.add_column("messages", sa.Column("deleted_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve chat deletions.")
