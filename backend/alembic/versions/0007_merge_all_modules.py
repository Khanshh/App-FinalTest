"""Merge account/venue search and login-noti migration heads.

Revision ID: 0007_merge_all_modules
Revises: 0005_venue_search, 0006_notification_deletion
Create Date: 2026-12-09 17:06:00
"""

from collections.abc import Sequence

revision: str = "0007_merge_all_modules"
down_revision: str | Sequence[str] | None = ("0005_venue_search", "0006_notification_deletion")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
