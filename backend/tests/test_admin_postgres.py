from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, update
from sqlalchemy.orm import sessionmaker

from app.core.database import get_db
from app.identity.models import AuthSession, User, UserRole
from app.identity.otp import hash_password
from app.main import create_app

pytestmark = pytest.mark.integration
ADMIN_ME = "/api/v1/admin/me"


@pytest.fixture
def admin_account(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                sessions = sessionmaker(bind=connection, join_transaction_mode="create_savepoint")
                user_id = uuid4()
                credentials = {"email": f"{user_id.hex}@gmail.com", "password": uuid4().hex}
                with sessions.begin() as db:
                    db.add(
                        User(
                            id=user_id,
                            email=credentials["email"],
                            password_hash=hash_password(credentials["password"]),
                        )
                    )
                    db.flush()
                    db.add(UserRole(user_id=user_id, role_code="ADMIN"))

                def test_db():
                    with sessions() as db:
                        yield db

                app = create_app()
                app.dependency_overrides[get_db] = test_db
                with TestClient(app) as client:
                    yield client, sessions, user_id, credentials
            finally:
                transaction.rollback()
    finally:
        engine.dispose()


def login(client, credentials):
    response = client.post("/api/v1/auth/login", json=credentials)
    assert response.status_code == 200
    return response.json()


def bearer(session):
    return {"Authorization": f"Bearer {session['accessToken']}"}


def test_role_revocation_applies_to_existing_session(admin_account):
    client, sessions, user_id, credentials = admin_account
    headers = bearer(login(client, credentials))
    assert client.get(ADMIN_ME, headers=headers).status_code == 200
    assert client.get("/api/v1/owner/payment-qrs", headers=headers).status_code == 403
    with sessions.begin() as db:
        db.execute(
            delete(UserRole).where(UserRole.user_id == user_id, UserRole.role_code == "ADMIN")
        )
    assert client.get(ADMIN_ME, headers=headers).status_code == 403
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json() == {"userId": str(user_id), "email": credentials["email"]}


def test_logout_revokes_only_selected_session(admin_account):
    client, _, _, credentials = admin_account
    first = login(client, credentials)
    second = login(client, credentials)
    assert client.get(ADMIN_ME, headers=bearer(first)).status_code == 200
    refresh = {"refreshToken": first["refreshToken"]}
    assert client.post("/api/v1/auth/logout", json=refresh).status_code == 204
    assert client.get(ADMIN_ME, headers=bearer(first)).status_code == 401
    assert client.post("/api/v1/auth/refresh", json=refresh).status_code == 401
    assert client.get(ADMIN_ME, headers=bearer(second)).status_code == 200


def test_expired_access_token_can_be_refreshed(admin_account):
    client, sessions, user_id, credentials = admin_account
    session = login(client, credentials)
    with sessions.begin() as db:
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id)
            .values(access_expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
    assert client.get(ADMIN_ME, headers=bearer(session)).status_code == 401
    refreshed = client.post("/api/v1/auth/refresh", json={"refreshToken": session["refreshToken"]})
    assert refreshed.status_code == 200
    assert client.get(ADMIN_ME, headers=bearer(refreshed.json())).status_code == 200
