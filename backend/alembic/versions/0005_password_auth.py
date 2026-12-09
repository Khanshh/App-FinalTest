"""Add password credentials and staged registration/reset state without changing existing accounts."""

import sqlalchemy as sa

from alembic import op

revision = "0005_password_auth"
down_revision = "0004_merge_otp_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("password_hash", sa.String(256), nullable=True))
    op.add_column("otp_challenges", sa.Column("pending_password_hash", sa.String(256)))
    op.add_column("otp_challenges", sa.Column("reset_token_hash", sa.LargeBinary()))
    op.add_column("otp_challenges", sa.Column("reset_expires_at", sa.DateTime(timezone=True)))
    op.create_unique_constraint(
        "uq_otp_challenges_reset_token_hash", "otp_challenges", ["reset_token_hash"]
    )


def downgrade() -> None:
    raise RuntimeError("Use a reviewed forward migration to preserve credentials and reset state.")
