"""Merge the independent OTP/session and notification revisions."""

revision = "0004_merge_otp_notifications"
down_revision = ("0003_otp_sessions", "0003_notifications")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    raise RuntimeError("Use a reviewed forward migration to preserve both branches.")
