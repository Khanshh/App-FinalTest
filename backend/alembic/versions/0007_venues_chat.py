"""Add minimal venue records used by venue conversations.

Revision ID: 0007_venues_chat
Revises: 0006_merge_chat_media_legacy_auth
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0007_venues_chat"
down_revision = "0006_merge_chat_media_legacy_auth"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "venues",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("length(btrim(name)) > 0", name="ck_venues_name"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_venues_owner_created", "venues", ["owner_id", "created_at", "id"])
    op.create_foreign_key(
        "fk_conversations_venue_id",
        "conversations",
        "venues",
        ["venue_id"],
        ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("fk_conversations_venue_id", "conversations", type_="foreignkey")
    op.drop_index("ix_venues_owner_created", table_name="venues")
    op.drop_table("venues")
