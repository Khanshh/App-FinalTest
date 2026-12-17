"""Add owner_applications table and court metadata columns for owner role.

Revision ID: 0008_owner_role
Revises: 0007_merge_all_modules
Create Date: 2026-12-14 11:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0008_owner_role"
down_revision: str | Sequence[str] | None = "0007_merge_all_modules"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "courts",
        sa.Column(
            "court_category",
            sa.String(length=32),
            server_default=sa.text("'STANDARD'"),
            nullable=False,
        ),
    )
    op.add_column(
        "courts",
        sa.Column(
            "opening_hour",
            sa.SmallInteger(),
            server_default=sa.text("6"),
            nullable=False,
        ),
    )
    op.add_column(
        "courts",
        sa.Column(
            "closing_hour",
            sa.SmallInteger(),
            server_default=sa.text("22"),
            nullable=False,
        ),
    )
    op.add_column(
        "courts",
        sa.Column(
            "image_urls",
            sa.Text(),
            server_default=sa.text("'[]'"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "ck_courts_operating_hours",
        "courts",
        "opening_hour >= 0 AND opening_hour < closing_hour AND closing_hour <= 24",
    )

    op.create_table(
        "owner_applications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "applicant_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("application_code", sa.String(length=24), nullable=False, unique=True),
        sa.Column("applicant_name", sa.String(length=120), nullable=False),
        sa.Column("venue_name", sa.String(length=150), nullable=False),
        sa.Column("hourly_price_vnd", sa.BigInteger(), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("contact_phone", sa.String(length=20), nullable=True),
        sa.Column(
            "attachment_urls",
            sa.Text(),
            server_default=sa.text("'[]'"),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.String(length=16),
            server_default=sa.text("'PENDING'"),
            nullable=False,
        ),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_venue_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("venues.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "length(btrim(applicant_name)) > 0", name="ck_owner_applications_applicant_name"
        ),
        sa.CheckConstraint(
            "length(btrim(venue_name)) > 0", name="ck_owner_applications_venue_name"
        ),
        sa.CheckConstraint("hourly_price_vnd > 0", name="ck_owner_applications_hourly_price"),
        sa.CheckConstraint("length(btrim(address)) > 0", name="ck_owner_applications_address"),
        sa.CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_owner_applications_status",
        ),
    )
    op.create_index(
        "ix_owner_applications_user_created",
        "owner_applications",
        ["applicant_user_id", sa.text("created_at DESC")],
    )
    op.create_index("ix_owner_applications_status", "owner_applications", ["status"])


def downgrade() -> None:
    op.drop_index("ix_owner_applications_status", table_name="owner_applications")
    op.drop_index("ix_owner_applications_user_created", table_name="owner_applications")
    op.drop_table("owner_applications")

    op.drop_constraint("ck_courts_operating_hours", "courts", type_="check")
    op.drop_column("courts", "image_urls")
    op.drop_column("courts", "closing_hour")
    op.drop_column("courts", "opening_hour")
    op.drop_column("courts", "court_category")
