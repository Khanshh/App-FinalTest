"""Merge the venue search and chat histories onto one venue table."""

from alembic import op

revision = "0008_merge_venue_chat"
down_revision = ("0007_merge_all_modules", "0007_venues_chat")
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Alembic's environment stages whichever venue table was created first.
    # Keep the search table so existing courts retain their foreign keys.
    op.execute(
        """
        DO $$
        BEGIN
            IF to_regclass('venues_search_legacy') IS NOT NULL THEN
                ALTER TABLE venues RENAME TO venues_chat_legacy;
                ALTER TABLE venues_chat_legacy
                    RENAME CONSTRAINT venues_pkey TO venues_chat_legacy_pkey;
                ALTER TABLE venues_search_legacy RENAME TO venues;
                ALTER TABLE venues RENAME CONSTRAINT venues_search_legacy_pkey TO venues_pkey;
            END IF;
        END
        $$;
        """
    )
    op.alter_column("venues", "address", nullable=True)
    op.alter_column("venues", "contact_phone", nullable=True)
    op.execute(
        "INSERT INTO venues (id, owner_id, name, created_at, updated_at) "
        "SELECT id, owner_id, name, created_at, created_at FROM venues_chat_legacy"
    )
    op.drop_constraint("fk_conversations_venue_id", "conversations", type_="foreignkey")
    op.create_foreign_key(
        "fk_conversations_venue_id",
        "conversations",
        "venues",
        ["venue_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.drop_table("venues_chat_legacy")
    op.create_index("ix_venues_owner_created", "venues", ["owner_id", "created_at", "id"])


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve venues referenced by chats and courts.")
