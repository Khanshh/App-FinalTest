from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.identity.models import AuthSession, OtpChallenge, Role, User, UserRole


@pytest.mark.integration
def test_identity_integrity_and_mapping(test_database_url):
    parsed = test_database_url
    if (
        parsed.drivername != "postgresql+psycopg"
        or not (
            parsed.database == "shuttle_test" or (parsed.database or "").startswith("shuttle_test_")
        )
        or parsed == get_settings().database_url
    ):
        pytest.fail("A separate shuttle_test database is required")
    engine = create_engine(parsed)
    try:
        inspector = inspect(engine)
        for table in ("users", "roles", "user_roles", "auth_sessions", "otp_challenges"):
            assert inspector.has_table(table)
        assert "password_hash" in {column["name"] for column in inspector.get_columns("users")}
        assert {"pending_password_hash", "reset_token_hash", "reset_expires_at"} <= {
            column["name"] for column in inspector.get_columns("otp_challenges")
        }
        assert "uq_otp_challenges_reset_token_hash" in {
            constraint["name"] for constraint in inspector.get_unique_constraints("otp_challenges")
        }
        assert {i["name"] for i in inspector.get_indexes("user_roles")} >= {
            "ix_user_roles_role_code_user_id"
        }
        assert {i["name"] for i in inspector.get_indexes("otp_challenges")} >= {
            "ix_otp_challenges_email_purpose_created",
            "ix_otp_challenges_user_id",
        }
        with engine.connect() as connection, connection.begin():
            # Roll back all test rows, even on success; never delete existing data.
            transaction = connection.begin_nested()
            try:
                with Session(bind=connection) as session:
                    assert set(session.scalars(select(Role.code))) >= {"CUSTOMER", "OWNER", "ADMIN"}
                    now = datetime.now(UTC)
                    user = User(email=f"{uuid4().hex}@example.test")
                    session.add(user)
                    session.flush()
                    session.add_all(
                        [
                            UserRole(user_id=user.id, role_code="CUSTOMER"),
                            UserRole(user_id=user.id, role_code="OWNER"),
                        ]
                    )
                    session.add_all(
                        [
                            AuthSession(
                                user_id=user.id,
                                refresh_token_hash=uuid4().bytes,
                                expires_at=now + timedelta(days=1),
                            ),
                            AuthSession(
                                user_id=user.id,
                                refresh_token_hash=uuid4().bytes,
                                expires_at=now + timedelta(days=1),
                            ),
                            OtpChallenge(
                                target_email=user.email,
                                purpose="login",
                                verifier=b"test-verifier",
                                expires_at=now + timedelta(minutes=5),
                            ),
                        ]
                    )
                    session.flush()
                    invalid = [
                        User(email=user.email),
                        User(email=" NotNormalized@example.test "),
                        UserRole(user_id=uuid4(), role_code="CUSTOMER"),
                        UserRole(user_id=user.id, role_code="CUSTOMER"),
                        AuthSession(
                            user_id=user.id,
                            refresh_token_hash=b"bad",
                            created_at=now,
                            expires_at=now,
                        ),
                        OtpChallenge(
                            target_email=user.email,
                            purpose="login",
                            verifier=b"x",
                            expires_at=now + timedelta(minutes=1),
                            attempt_count=-1,
                        ),
                    ]
                    for record in invalid:
                        with pytest.raises(IntegrityError), session.begin_nested():
                            session.add(record)
                            session.flush()
                    assert (
                        session.execute(
                            text("SELECT count(*) FROM auth_sessions WHERE user_id = :id"),
                            {"id": user.id},
                        ).scalar_one()
                        == 2
                    )
            finally:
                transaction.rollback()
    finally:
        engine.dispose()
