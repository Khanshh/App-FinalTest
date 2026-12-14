"""booking reviews

Revision ID: 0010_booking_reviews
Revises: 0009_chat_deletion
Create Date: 2026-12-14 22:33:48.385372
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010_booking_reviews"
down_revision: str | Sequence[str] | None = "0009_chat_deletion"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_media_assets_size", "media_assets", type_="check")
    op.drop_constraint("ck_media_assets_mime_type", "media_assets", type_="check")
    op.create_check_constraint(
        "ck_media_assets_size",
        "media_assets",
        "size_bytes > 0 AND size_bytes <= CASE WHEN mime_type = 'video/mp4' THEN 31457280 ELSE 5242880 END",
    )
    op.create_check_constraint(
        "ck_media_assets_mime_type",
        "media_assets",
        "mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4')",
    )
    op.create_table(
        "review_tags",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("label", sa.String(length=100), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("label"),
    )
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("booking_code", sa.String(length=32), nullable=False),
        sa.Column("customer_id", sa.UUID(), nullable=False),
        sa.Column("court_id", sa.UUID(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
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
            "(status = 'CANCELLED') = (cancelled_at IS NOT NULL)", name="ck_bookings_cancelled_at"
        ),
        sa.CheckConstraint(
            "status IN ('PENDING_PAYMENT','CONFIRMED','CANCELLED')", name="ck_bookings_status"
        ),
        sa.CheckConstraint("end_at > start_at", name="ck_bookings_period"),
        sa.CheckConstraint("length(btrim(booking_code)) > 0", name="ck_bookings_code"),
        sa.ForeignKeyConstraint(
            ["court_id"],
            ["courts.id"],
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("booking_code"),
        sa.UniqueConstraint("id", "customer_id", name="uq_bookings_id_customer"),
    )
    op.create_index(
        "ix_bookings_customer_start", "bookings", ["customer_id", "start_at", "id"], unique=False
    )
    op.create_table(
        "reviews",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("booking_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("rating", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.String(length=500), nullable=True),
        sa.Column("is_anonymous", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
        sa.ForeignKeyConstraint(
            ["booking_id", "author_id"],
            ["bookings.id", "bookings.customer_id"],
            name="fk_reviews_booking_customer",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("booking_id"),
    )
    op.create_table(
        "review_media",
        sa.Column("review_id", sa.Uuid(), nullable=False),
        sa.Column("media_id", sa.UUID(), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False),
        sa.CheckConstraint("sort_order BETWEEN 1 AND 5", name="ck_review_media_position"),
        sa.ForeignKeyConstraint(
            ["media_id"],
            ["media_assets.id"],
        ),
        sa.ForeignKeyConstraint(
            ["review_id"],
            ["reviews.id"],
        ),
        sa.PrimaryKeyConstraint("review_id", "media_id"),
        sa.UniqueConstraint("review_id", "sort_order", name="uq_review_media_position"),
    )
    op.create_table(
        "review_tag_links",
        sa.Column("review_id", sa.Uuid(), nullable=False),
        sa.Column("tag_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["review_id"],
            ["reviews.id"],
        ),
        sa.ForeignKeyConstraint(
            ["tag_id"],
            ["review_tags.id"],
        ),
        sa.PrimaryKeyConstraint("review_id", "tag_id"),
    )


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve bookings, reviews and media.")
