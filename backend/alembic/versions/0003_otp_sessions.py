"""Track OTP lockout and short-lived bearer credentials."""

import sqlalchemy as sa

from alembic import op

revision = "0003_otp_sessions"
down_revision = "0002_identity_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("otp_challenges", sa.Column("locked_until", sa.DateTime(timezone=True)))
    op.add_column("auth_sessions", sa.Column("access_token_hash", sa.LargeBinary()))
    op.add_column("auth_sessions", sa.Column("access_expires_at", sa.DateTime(timezone=True)))
    op.create_unique_constraint(
        "uq_auth_sessions_access_token_hash", "auth_sessions", ["access_token_hash"]
    )


def downgrade() -> None:
    raise RuntimeError("Create a forward migration to preserve session and lockout state.")
