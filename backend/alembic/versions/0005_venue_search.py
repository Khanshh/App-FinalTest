"""Venue and court tables for public search and discovery.

Revision ID: 0005_venue_search
Revises: 0004_account_module
Create Date: 2026-12-09 16:05:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0005_venue_search"
down_revision: str | Sequence[str] | None = "0004_account_module"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "venues",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("contact_phone", sa.String(length=20), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("amenities", sa.Text(), nullable=True),
        sa.Column("court_type", sa.String(length=16), server_default=sa.text("'INDOOR'"), nullable=False),
        sa.Column("rating", sa.Float(), server_default=sa.text("4.5"), nullable=False),
        sa.Column("review_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("distance_km", sa.Float(), server_default=sa.text("0"), nullable=False),
        sa.Column("available_slots_today", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("opening_hour", sa.SmallInteger(), nullable=True),
        sa.Column("closing_hour", sa.SmallInteger(), nullable=True),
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
        sa.CheckConstraint("length(btrim(name)) > 0", name="ck_venues_name"),
        sa.CheckConstraint("length(btrim(address)) > 0", name="ck_venues_address"),
        sa.CheckConstraint(
            "court_type IN ('INDOOR', 'OUTDOOR', 'MIXED')", name="ck_venues_court_type"
        ),
        sa.CheckConstraint("rating >= 0 AND rating <= 5", name="ck_venues_rating"),
        sa.CheckConstraint("distance_km >= 0", name="ck_venues_distance_km"),
        sa.CheckConstraint(
            "(opening_hour IS NULL AND closing_hour IS NULL) OR "
            "(opening_hour IS NOT NULL AND closing_hour IS NOT NULL "
            "AND opening_hour >= 0 AND opening_hour < closing_hour AND closing_hour <= 24)",
            name="ck_venues_operating_hours",
        ),
    )
    op.create_index("ix_venues_owner_id", "venues", ["owner_id"])

    op.create_table(
        "courts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "venue_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("venues.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("hourly_price_vnd", sa.BigInteger(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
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
        sa.CheckConstraint("length(btrim(name)) > 0", name="ck_courts_name"),
        sa.CheckConstraint("hourly_price_vnd > 0", name="ck_courts_price"),
    )
    op.create_index("ix_courts_venue_active", "courts", ["venue_id", "is_active"])


def downgrade() -> None:
    op.drop_index("ix_courts_venue_active", table_name="courts")
    op.drop_table("courts")
    op.drop_index("ix_venues_owner_id", table_name="venues")
    op.drop_table("venues")
