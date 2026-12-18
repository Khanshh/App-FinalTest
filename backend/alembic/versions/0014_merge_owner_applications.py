"""Reconcile the mobile and admin owner application histories."""

import sqlalchemy as sa

from alembic import op

revision = "0014_merge_owner_applications"
down_revision = ("0013_merge_owner_bookings", "0008_owner_applications")
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Keep the Admin table so documents and review history retain their FKs.
    # env.py stages whichever table was present before the second CREATE.
    op.execute(
        """
        DO $$
        BEGIN
            IF to_regclass('owner_admin_legacy') IS NOT NULL THEN
                ALTER TABLE owner_applications RENAME TO owner_mobile_legacy;
                ALTER TABLE owner_mobile_legacy RENAME CONSTRAINT owner_applications_pkey
                    TO owner_mobile_legacy_pkey;
                ALTER TABLE owner_admin_legacy RENAME TO owner_applications;
                ALTER TABLE owner_applications RENAME CONSTRAINT owner_admin_legacy_pkey
                    TO owner_applications_pkey;
            END IF;
        END
        $$;
        """
    )
    op.alter_column("owner_applications", "applicant_name", type_=sa.String(120))
    op.alter_column("owner_applications", "applicant_phone", nullable=True)
    op.add_column("owner_applications", sa.Column("application_code", sa.String(24)))
    op.add_column("owner_applications", sa.Column("hourly_price_vnd", sa.BigInteger()))
    op.create_check_constraint(
        "ck_owner_applications_hourly_price", "owner_applications", "hourly_price_vnd > 0"
    )
    op.add_column("owner_application_documents", sa.Column("mobile_position", sa.Integer()))
    op.execute(
        """
        INSERT INTO owner_applications (
            id, applicant_user_id, application_code, applicant_name, applicant_email,
            applicant_phone, facility_name, facility_address, hourly_price_vnd, status,
            rejection_reason, approved_venue_id, submitted_at, reviewed_at, created_at, updated_at
        )
        SELECT m.id, m.applicant_user_id, m.application_code, m.applicant_name, u.email,
               NULLIF(btrim(m.contact_phone), ''), m.venue_name, m.address, m.hourly_price_vnd,
               m.status, m.rejection_reason, m.created_venue_id, m.created_at, m.reviewed_at,
               m.created_at, m.updated_at
        FROM owner_mobile_legacy m JOIN users u ON u.id = m.applicant_user_id
        """
    )
    op.execute(
        """
        INSERT INTO owner_application_documents (
            id, application_id, doc_type, title, file_meta, file_url, mobile_position, created_at
        )
        SELECT gen_random_uuid(), m.id, 'OTHER', 'Tệp đính kèm ' || a.pos,
               'URI', a.url, a.pos, m.created_at
        FROM owner_mobile_legacy m
        CROSS JOIN LATERAL jsonb_array_elements_text(m.attachment_urls::jsonb)
            WITH ORDINALITY AS a(url, pos)
        """
    )
    op.drop_table("owner_mobile_legacy")
    op.create_unique_constraint(
        "owner_applications_application_code_key", "owner_applications", ["application_code"]
    )


def downgrade() -> None:
    raise RuntimeError("Use a forward migration to preserve owner applications and review history.")
