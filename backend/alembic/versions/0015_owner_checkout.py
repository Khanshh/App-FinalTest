"""Snapshot the receiving bank and owner for manual transfers."""

import sqlalchemy as sa

from alembic import op

revision = "0015_owner_checkout"
down_revision = "0014_merge_owner_applications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing attempts always used MB and must keep their original SePay flow.
    op.add_column(
        "payment_attempts",
        sa.Column("bank_code", sa.String(12), nullable=False, server_default="MB"),
    )
    op.alter_column("payment_attempts", "bank_code", server_default=None)
    op.alter_column("payment_attempts", "recipient_name", type_=sa.String(120))
    op.add_column(
        "payment_attempts", sa.Column("recipient_owner_id", sa.Uuid(), sa.ForeignKey("users.id"))
    )
    op.add_column("payment_attempts", sa.Column("reported_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    raise RuntimeError("Preserve payment recipients and reports with a forward migration.")
