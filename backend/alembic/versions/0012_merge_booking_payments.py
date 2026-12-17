"""Reconcile the booking history and payment branches."""

import sqlalchemy as sa

from alembic import op

revision = "0012_merge_booking_payments"
down_revision = ("0011_review_tags", "0010_booking_payments")
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF to_regclass('bookings_reviews_legacy') IS NOT NULL THEN
                ALTER TABLE bookings RENAME TO bookings_payments_legacy;
                ALTER TABLE bookings_reviews_legacy RENAME TO bookings;
            END IF;
        END
        $$;
        """
    )
    for column in (
        sa.Column("idempotency_key", sa.String(128)),
        sa.Column("request_hash", sa.String(64)),
        sa.Column("player_count", sa.Integer()),
        sa.Column("total_vnd", sa.BigInteger()),
        sa.Column("hold_expires_at", sa.DateTime(timezone=True)),
        sa.Column("confirmed_at", sa.DateTime(timezone=True)),
    ):
        op.add_column("bookings", column)
    op.drop_constraint("ck_bookings_status", "bookings", type_="check")
    op.create_check_constraint(
        "ck_bookings_status",
        "bookings",
        "status IN ('PENDING_PAYMENT', 'HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED')",
    )
    op.create_unique_constraint(
        "uq_bookings_customer_key", "bookings", ["customer_id", "idempotency_key"]
    )
    op.create_check_constraint(
        "ck_bookings_checkout_values",
        "bookings",
        """
        (idempotency_key IS NULL AND request_hash IS NULL AND player_count IS NULL
            AND total_vnd IS NULL AND hold_expires_at IS NULL AND confirmed_at IS NULL
            AND status NOT IN ('HELD', 'EXPIRED'))
        OR (idempotency_key IS NOT NULL AND request_hash IS NOT NULL
            AND player_count IS NOT NULL AND player_count > 0
            AND total_vnd IS NOT NULL AND total_vnd > 0 AND hold_expires_at IS NOT NULL)
        """,
    )
    op.execute(
        """
        INSERT INTO bookings (
            id, booking_code, customer_id, court_id, start_at, end_at, status, created_at,
            idempotency_key, request_hash, player_count, total_vnd, hold_expires_at, confirmed_at
        )
        SELECT payment.id, payment.booking_code, payment.user_id, slot.court_id,
            slot.starts_at, slot.ends_at, payment.status, payment.created_at,
            payment.idempotency_key, payment.request_hash, payment.player_count,
            payment.total_vnd, payment.hold_expires_at, payment.confirmed_at
        FROM bookings_payments_legacy AS payment
        LEFT JOIN booking_slots AS slot ON slot.booking_id = payment.id
        """
    )
    for table in ("booking_slots", "payment_attempts"):
        name = f"{table}_booking_id_fkey"
        op.drop_constraint(name, table, type_="foreignkey")
        op.create_foreign_key(name, table, "bookings", ["booking_id"], ["id"])
    op.drop_table("bookings_payments_legacy")
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conrelid = 'bookings'::regclass AND conname = 'bookings_reviews_legacy_pkey'
            ) THEN
                ALTER TABLE bookings RENAME CONSTRAINT bookings_reviews_legacy_pkey TO bookings_pkey;
                ALTER TABLE bookings RENAME CONSTRAINT bookings_reviews_legacy_booking_code_key
                    TO bookings_booking_code_key;
            END IF;
        END
        $$;
        """
    )
    op.create_index("ix_bookings_status_expires", "bookings", ["status", "hold_expires_at"])


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve booking and payment history.")
