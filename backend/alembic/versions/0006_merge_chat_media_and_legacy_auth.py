"""Merge the legacy authentication and current chat/media migration branches."""

revision = "0006_merge_chat_media_legacy_auth"
down_revision = ("0005_password_auth", "0005_media_assets")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    raise RuntimeError("Use a reviewed forward migration to preserve both schema histories.")
