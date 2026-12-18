"""Add owner_applications, documents, and review history tables.

Revision ID: 0008_owner_applications
Revises: 0007_merge_all_modules
Create Date: 2026-12-17 00:12:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0008_owner_applications"
down_revision: str | Sequence[str] | None = "0007_merge_all_modules"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "owner_applications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("applicant_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("applicant_name", sa.String(length=100), nullable=False),
        sa.Column("applicant_phone", sa.String(length=20), nullable=False),
        sa.Column("applicant_email", sa.String(length=254), nullable=False),
        sa.Column("facility_name", sa.String(length=150), nullable=False),
        sa.Column("facility_address", sa.Text(), nullable=False),
        sa.Column("facility_description", sa.Text(), nullable=True),
        sa.Column(
            "facility_court_type",
            sa.String(length=16),
            server_default=sa.text("'INDOOR'"),
            nullable=False,
        ),
        sa.Column(
            "facility_photo_count",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.String(length=16),
            server_default=sa.text("'PENDING'"),
            nullable=False,
        ),
        sa.Column("reviewer_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("approved_venue_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.CheckConstraint("length(btrim(applicant_name)) > 0", name="ck_owner_app_name"),
        sa.CheckConstraint("length(btrim(applicant_phone)) > 0", name="ck_owner_app_phone"),
        sa.CheckConstraint(
            "applicant_email = lower(btrim(applicant_email)) AND length(applicant_email) > 0",
            name="ck_owner_app_email_normalized",
        ),
        sa.CheckConstraint("length(btrim(facility_name)) > 0", name="ck_owner_app_facility_name"),
        sa.CheckConstraint(
            "length(btrim(facility_address)) > 0", name="ck_owner_app_facility_addr"
        ),
        sa.CheckConstraint(
            "facility_court_type IN ('INDOOR', 'OUTDOOR', 'MIXED')",
            name="ck_owner_app_court_type",
        ),
        sa.CheckConstraint("facility_photo_count >= 0", name="ck_owner_app_photo_count"),
        sa.CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="ck_owner_app_status",
        ),
        sa.CheckConstraint(
            "status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND length(btrim(rejection_reason)) > 0)",
            name="ck_owner_app_rejection_reason",
        ),
        sa.ForeignKeyConstraint(["applicant_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["approved_venue_id"], ["venues.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["reviewer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_owner_applications_status_submitted",
        "owner_applications",
        ["status", "submitted_at"],
    )
    op.create_index(
        "ix_owner_applications_applicant_user_id",
        "owner_applications",
        ["applicant_user_id"],
    )

    op.create_table(
        "owner_application_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("application_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("doc_type", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("file_meta", sa.String(length=100), nullable=False),
        sa.Column("file_url", sa.Text(), nullable=True),
        sa.Column(
            "viewed_by_admin",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "doc_type IN ('CCCD_FRONT', 'CCCD_BACK', 'BUSINESS_LICENSE', 'FACILITY_PHOTO', 'OTHER')",
            name="ck_owner_app_doc_type",
        ),
        sa.CheckConstraint("length(btrim(title)) > 0", name="ck_owner_app_doc_title"),
        sa.CheckConstraint("length(btrim(file_meta)) > 0", name="ck_owner_app_doc_meta"),
        sa.ForeignKeyConstraint(["application_id"], ["owner_applications.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_owner_app_docs_application_id",
        "owner_application_documents",
        ["application_id"],
    )

    op.create_table(
        "owner_application_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("application_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("reviewer_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("decision", sa.String(length=16), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "decision IN ('APPROVED', 'REJECTED')",
            name="ck_owner_app_review_decision",
        ),
        sa.CheckConstraint(
            "decision <> 'REJECTED' OR (reason IS NOT NULL AND length(btrim(reason)) > 0)",
            name="ck_owner_app_review_reason",
        ),
        sa.ForeignKeyConstraint(["application_id"], ["owner_applications.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_owner_app_reviews_application_id",
        "owner_application_reviews",
        ["application_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_owner_app_reviews_application_id", table_name="owner_application_reviews")
    op.drop_table("owner_application_reviews")
    op.drop_index("ix_owner_app_docs_application_id", table_name="owner_application_documents")
    op.drop_table("owner_application_documents")
    op.drop_index("ix_owner_applications_applicant_user_id", table_name="owner_applications")
    op.drop_index("ix_owner_applications_status_submitted", table_name="owner_applications")
    op.drop_table("owner_applications")
