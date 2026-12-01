"""Create shared identity foundation and seed role codes."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0002_identity_foundation"
down_revision = "0001_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False, unique=True),
        sa.Column("full_name", sa.String(100)),
        sa.Column("phone", sa.String(20)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "email = lower(btrim(email)) AND length(email) > 0", name="ck_users_email_normalized"
        ),
        sa.CheckConstraint(
            "full_name IS NULL OR length(btrim(full_name)) > 0", name="ck_users_full_name"
        ),
    )
    roles = op.create_table("roles", sa.Column("code", sa.String(32), primary_key=True))
    op.bulk_insert(roles, [{"code": role} for role in ("CUSTOMER", "OWNER", "ADMIN")])
    op.create_table(
        "user_roles",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column(
            "role_code",
            sa.String(32),
            sa.ForeignKey("roles.code", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_user_roles_role_code_user_id", "user_roles", ["role_code", "user_id"])
    op.create_table(
        "auth_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("refresh_token_hash", sa.LargeBinary(), nullable=False, unique=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("expires_at > created_at", name="ck_auth_sessions_expiry"),
        sa.CheckConstraint(
            "revoked_at IS NULL OR revoked_at >= created_at", name="ck_auth_sessions_revocation"
        ),
    )
    op.create_index("ix_auth_sessions_user_id", "auth_sessions", ["user_id"])
    op.create_table(
        "otp_challenges",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT")
        ),
        sa.Column("target_email", sa.String(254), nullable=False),
        sa.Column("purpose", sa.String(32), nullable=False),
        sa.Column("verifier", sa.LargeBinary(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True)),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.CheckConstraint(
            "target_email = lower(btrim(target_email)) AND length(target_email) > 0",
            name="ck_otp_challenges_email_normalized",
        ),
        sa.CheckConstraint("expires_at > created_at", name="ck_otp_challenges_expiry"),
        sa.CheckConstraint(
            "consumed_at IS NULL OR consumed_at >= created_at", name="ck_otp_challenges_consumed"
        ),
        sa.CheckConstraint("attempt_count >= 0", name="ck_otp_challenges_attempt_count"),
    )
    op.create_index(
        "ix_otp_challenges_email_purpose_created",
        "otp_challenges",
        ["target_email", "purpose", sa.text("created_at DESC")],
    )
    op.create_index("ix_otp_challenges_user_id", "otp_challenges", ["user_id"])


def downgrade() -> None:
    raise RuntimeError(
        "Identity downgrade is intentionally disabled to protect data; restore a backup or create a forward migration."
    )
