"""Account module tables: profiles, owner payment QRs, owner promotions, support tickets.

Revision ID: 0004_account_module
Revises: 0003_otp_sessions
Create Date: 2026-12-03 21:55:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004_account_module"
down_revision: str | Sequence[str] | None = "0003_otp_sessions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "user_profiles",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column("avatar_url", sa.String(length=500), nullable=True),
        sa.Column("date_of_birth", sa.String(length=10), nullable=True),
        sa.Column("area", sa.String(length=150), nullable=True),
        sa.Column("gender", sa.String(length=16), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "gender IS NULL OR gender IN ('MALE', 'FEMALE', 'OTHER')",
            name="ck_user_profiles_gender",
        ),
    )

    op.create_table(
        "owner_payment_qrs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("bank_name", sa.String(length=100), nullable=False),
        sa.Column("account_number", sa.String(length=50), nullable=False),
        sa.Column("account_holder", sa.String(length=120), nullable=False),
        sa.Column("qr_image_url", sa.Text(), nullable=True),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("true"), nullable=False),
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
        sa.CheckConstraint("length(btrim(bank_name)) > 0", name="ck_owner_qr_bank_name"),
        sa.CheckConstraint("length(btrim(account_number)) > 0", name="ck_owner_qr_account_number"),
        sa.CheckConstraint("length(btrim(account_holder)) > 0", name="ck_owner_qr_account_holder"),
    )
    op.create_index("ix_owner_payment_qrs_owner_id", "owner_payment_qrs", ["owner_id"])

    op.create_table(
        "owner_promotions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("discount_type", sa.String(length=16), nullable=False),
        sa.Column("discount_value", sa.BigInteger(), nullable=False),
        sa.Column("min_order_vnd", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("venue_name", sa.String(length=150), nullable=False),
        sa.Column("court_scope", sa.String(length=150), nullable=False),
        sa.Column("time_window", sa.String(length=50), nullable=False),
        sa.Column("total_quantity", sa.Integer(), nullable=False),
        sa.Column("used_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("per_customer_limit", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("start_date", sa.String(length=10), nullable=False),
        sa.Column("end_date", sa.String(length=10), nullable=False),
        sa.Column(
            "status", sa.String(length=16), server_default=sa.text("'ACTIVE'"), nullable=False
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
        sa.CheckConstraint("length(btrim(title)) > 0", name="ck_owner_promotions_title"),
        sa.CheckConstraint(
            "discount_type IN ('PERCENT', 'FIXED')", name="ck_owner_promotions_discount_type"
        ),
        sa.CheckConstraint("discount_value > 0", name="ck_owner_promotions_discount_value"),
        sa.CheckConstraint(
            "discount_type <> 'PERCENT' OR discount_value <= 100",
            name="ck_owner_promotions_percent_max",
        ),
        sa.CheckConstraint("min_order_vnd >= 0", name="ck_owner_promotions_min_order"),
        sa.CheckConstraint("total_quantity > 0", name="ck_owner_promotions_total_quantity"),
        sa.CheckConstraint("used_count >= 0", name="ck_owner_promotions_used_count"),
        sa.CheckConstraint("per_customer_limit > 0", name="ck_owner_promotions_customer_limit"),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'UPCOMING', 'ENDED', 'DRAFT')",
            name="ck_owner_promotions_status",
        ),
    )
    op.create_index("ix_owner_promotions_owner_status", "owner_promotions", ["owner_id", "status"])

    op.create_table(
        "support_tickets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("subject", sa.String(length=150), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("contact_phone", sa.String(length=20), nullable=True),
        sa.Column(
            "status", sa.String(length=16), server_default=sa.text("'RECEIVED'"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("length(btrim(subject)) > 0", name="ck_support_tickets_subject"),
        sa.CheckConstraint("length(btrim(message)) > 0", name="ck_support_tickets_message"),
        sa.CheckConstraint(
            "category IN ('BOOKING', 'COURT_ISSUE', 'PAYMENT', 'OTHER')",
            name="ck_support_tickets_category",
        ),
        sa.CheckConstraint(
            "status IN ('RECEIVED', 'IN_PROGRESS', 'RESOLVED')",
            name="ck_support_tickets_status",
        ),
    )
    op.create_index("ix_support_tickets_user_id", "support_tickets", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_support_tickets_user_id", table_name="support_tickets")
    op.drop_table("support_tickets")
    op.drop_index("ix_owner_promotions_owner_status", table_name="owner_promotions")
    op.drop_table("owner_promotions")
    op.drop_index("ix_owner_payment_qrs_owner_id", table_name="owner_payment_qrs")
    op.drop_table("owner_payment_qrs")
    op.drop_table("user_profiles")
