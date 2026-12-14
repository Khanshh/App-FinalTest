"""Populate the six selectable review tags."""

from uuid import NAMESPACE_URL, uuid5

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert

from alembic import op

revision = "0011_review_tags"
down_revision = "0010_booking_reviews"
branch_labels = None
depends_on = None


def upgrade() -> None:
    tags = sa.table(
        "review_tags",
        sa.column("id", sa.Uuid()),
        sa.column("label", sa.String()),
        sa.column("sort_order", sa.SmallInteger()),
    )
    labels = [
        "Sân sạch sẽ",
        "Đèn sáng tốt",
        "Nhân viên thân thiện",
        "Nước uống miễn phí",
        "Bãi xe rộng",
        "Giá hợp lý",
    ]
    rows = [
        {"id": uuid5(NAMESPACE_URL, f"shuttle/review-tag/{n}"), "label": label, "sort_order": n}
        for n, label in enumerate(labels, 1)
    ]
    op.execute(insert(tags).values(rows).on_conflict_do_nothing(index_elements=["label"]))


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve review tags in use.")
