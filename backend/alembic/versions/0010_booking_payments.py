"""Create booking holds and payment reconciliation tables."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ExcludeConstraint

from alembic import op

revision = "0010_booking_payments"
down_revision = "0009_chat_deletion"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("booking_code", sa.String(24), nullable=False, unique=True),
        sa.Column("idempotency_key", sa.String(128), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("player_count", sa.Integer(), nullable=False),
        sa.Column("total_vnd", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hold_expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_bookings_user_key"),
        sa.CheckConstraint("status IN ('HELD', 'CONFIRMED', 'EXPIRED')", name="ck_bookings_status"),
        sa.CheckConstraint("player_count > 0 AND total_vnd > 0", name="ck_bookings_values"),
    )
    op.create_index("ix_bookings_status_expires", "bookings", ["status", "hold_expires_at"])
    op.create_table(
        "booking_slots",
        sa.Column("booking_id", sa.Uuid(), sa.ForeignKey("bookings.id"), primary_key=True),
        sa.Column(
            "court_id", sa.Uuid(), sa.ForeignKey("courts.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hourly_price_vnd", sa.BigInteger(), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "starts_at < ends_at AND hourly_price_vnd > 0", name="ck_booking_slots_values"
        ),
        ExcludeConstraint(
            ("court_id", "="),
            (sa.text("tstzrange(starts_at, ends_at, '[)')"), "&&"),
            where=sa.text("released_at IS NULL"),
            name="ex_booking_slots_overlap",
        ),
    )
    op.create_index("ix_booking_slots_court", "booking_slots", ["court_id"])
    op.create_table(
        "payment_attempts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("booking_id", sa.Uuid(), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("reference", sa.String(24), nullable=False, unique=True),
        sa.Column("account_number", sa.String(32), nullable=False),
        sa.Column("recipient_name", sa.String(100), nullable=False),
        sa.Column("amount_vnd", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "status IN ('PENDING', 'PAID', 'EXPIRED')", name="ck_payment_attempts_status"
        ),
        sa.CheckConstraint("amount_vnd > 0", name="ck_payment_attempts_amount"),
    )
    op.create_index("ix_payment_attempts_booking", "payment_attempts", ["booking_id"])
    op.create_index(
        "uq_payment_attempts_pending_booking",
        "payment_attempts",
        ["booking_id"],
        unique=True,
        postgresql_where=sa.text("status = 'PENDING'"),
    )
    op.create_table(
        "payment_events",
        sa.Column("sepay_id", sa.BigInteger(), primary_key=True, autoincrement=False),
        sa.Column("payment_attempt_id", sa.Uuid(), sa.ForeignKey("payment_attempts.id")),
        sa.Column("payment_reference", sa.String(24)),
        sa.Column("bank_reference", sa.String(128), nullable=False),
        sa.Column("amount_vnd", sa.BigInteger(), nullable=False),
        sa.Column("transferred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("result", sa.String(32), nullable=False),
        sa.CheckConstraint("amount_vnd > 0", name="ck_payment_events_amount"),
    )


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve booking and payment history.")
