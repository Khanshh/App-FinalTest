import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, delete, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.models import UserProfile
from app.core.config import get_settings
from app.core.database import get_db
from app.identity import otp
from app.identity.models import AuthSession, OtpChallenge, User, UserRole
from app.main import create_app

pytestmark = pytest.mark.integration
AUTH = "/api/v1/auth"
PASSWORD = "long-safe-password"


@pytest.fixture
def auth_flow(test_database_url, monkeypatch):
    address = uuid4().hex + "@gmail.com"
    engine = create_engine(test_database_url)
    app = create_app()
    settings = get_settings().model_copy(
        update={
            "otp_hmac_key": SecretStr("x" * 32),
            "otp_smtp_user": "sender@gmail.com",
            "otp_smtp_password": SecretStr("test"),
        }
    )

    def database():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_db] = database
    codes = []
    monkeypatch.setattr(otp, "send_email", lambda s, a, code: codes.append(code))
    now = datetime.now(UTC)

    def advance(seconds):
        nonlocal now
        now += timedelta(seconds=seconds)

    monkeypatch.setattr(otp, "utc_now", lambda: now)
    monkeypatch.setattr("app.identity.sessions.utc_now", otp.utc_now)
    try:
        with TestClient(app) as client:
            yield client, engine, address, codes, advance
    finally:
        with engine.begin() as connection:
            users = select(User.id).where(User.email == address)
            connection.execute(delete(UserProfile).where(UserProfile.user_id.in_(users)))
            connection.execute(delete(AuthSession).where(AuthSession.user_id.in_(users)))
            connection.execute(delete(OtpChallenge).where(OtpChallenge.target_email == address))
            connection.execute(delete(UserRole).where(UserRole.user_id.in_(users)))
            connection.execute(delete(User).where(User.email == address))
        engine.dispose()


def register(client, address):
    return client.post(AUTH + "/register/request", json={"email": address, "password": PASSWORD})


def verify_register(client, address, code):
    return client.post(
        AUTH + "/register/verify", json={"email": address.replace("@", "+alias@"), "otp": code}
    )


def test_registration_password_login_and_session_lifecycle(auth_flow):
    client, engine, address, codes, advance = auth_flow
    assert register(client, address).status_code == 200
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == address)) is None

    registered = verify_register(client, address, codes[-1])
    assert registered.status_code == 200
    assert registered.headers["Cache-Control"] == "no-store"
    data = registered.json()
    assert data["email"] == address
    headers = {"Authorization": "Bearer " + data["accessToken"]}
    profile = {"fullName": "Mai Anh", "phone": "0912345678", "dateOfBirth": "2000-02-29"}
    assert client.patch("/api/v1/account/profile", headers=headers, json=profile).status_code == 200
    saved = client.get("/api/v1/account/profile", headers=headers).json()
    assert {key: saved[key] for key in profile} == profile
    assert saved["gender"] is None and saved["email"] == address
    assert verify_register(client, address, codes[-1]).status_code == 401
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == address))
        assert user.id == UUID(data["userId"])
        assert user.password_hash != PASSWORD
        assert otp.verify_password(PASSWORD, user.password_hash)
        assert db.scalars(select(UserRole.role_code).where(UserRole.user_id == user.id)).all() == [
            "CUSTOMER"
        ]
        session = db.scalar(select(AuthSession).where(AuthSession.user_id == user.id))
        assert session.access_token_hash == hashlib.sha256(data["accessToken"].encode()).digest()
        assert session.refresh_token_hash == hashlib.sha256(data["refreshToken"].encode()).digest()

    assert register(client, address).status_code == 409
    assert (
        client.post(AUTH + "/login", json={"email": address, "password": "wrong"}).status_code
        == 401
    )
    login = client.post(AUTH + "/login", json={"email": address, "password": PASSWORD})
    assert login.status_code == 200
    assert login.json()["userId"] == data["userId"]
    access = login.json()["accessToken"]
    refresh = login.json()["refreshToken"]
    assert (
        client.get(AUTH + "/me", headers={"Authorization": "Bearer " + access}).status_code == 200
    )

    advance(900)
    assert (
        client.get(AUTH + "/me", headers={"Authorization": "Bearer " + access}).status_code == 401
    )
    renewed = client.post(AUTH + "/refresh", json={"refreshToken": refresh})
    assert renewed.status_code == 200
    assert renewed.json()["refreshTokenExpiresAt"] == login.json()["refreshTokenExpiresAt"]
    assert client.post(AUTH + "/logout", json={"refreshToken": refresh}).status_code == 204
    assert client.post(AUTH + "/refresh", json={"refreshToken": refresh}).status_code == 401


def test_registration_otp_one_use_under_race_and_lockout(auth_flow):
    client, engine, address, codes, advance = auth_flow
    assert register(client, address).status_code == 200
    barrier = Barrier(2)

    def race(_):
        barrier.wait(timeout=5)
        return verify_register(client, address, codes[-1])

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(race, range(2)))
    assert sorted(response.status_code for response in responses) == [200, 401]

    # A different mailbox tests the retained five-attempt, fifteen-minute policy.
    other = uuid4().hex + "@gmail.com"
    try:
        assert register(client, other).status_code == 200
        wrong = "000001" if codes[-1] == "000000" else "000000"
        for _ in range(4):
            assert verify_register(client, other, wrong).status_code == 401
        fifth = verify_register(client, other, wrong)
        assert fifth.status_code == 429 and fifth.headers["Retry-After"] == "900"
        advance(900)
        assert register(client, other).status_code == 200
    finally:
        with engine.begin() as connection:
            connection.execute(delete(OtpChallenge).where(OtpChallenge.target_email == other))


def test_registration_expiry_and_attempts_survive_resend(auth_flow):
    client, engine, address, codes, advance = auth_flow
    assert register(client, address).status_code == 200
    expired_code = codes[-1]
    advance(300)
    assert verify_register(client, address, expired_code).status_code == 401
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == address)) is None
    assert register(client, address).status_code == 200
    wrong = "000001" if codes[-1] == "000000" else "000000"
    for _ in range(4):
        assert verify_register(client, address, wrong).status_code == 401
    advance(60)
    assert register(client, address).status_code == 200
    fifth = verify_register(client, address, wrong)
    assert fifth.status_code == 429
    assert fifth.headers["Retry-After"] == "900"


def test_legacy_account_recovers_password_and_revokes_old_sessions(auth_flow):
    client, engine, address, codes, advance = auth_flow
    with Session(engine) as db, db.begin():
        user = User(email=address)
        db.add(user)
        db.flush()
        db.add(UserRole(user_id=user.id, role_code="CUSTOMER"))
        old_token = "legacy-access"
        db.add(
            AuthSession(
                user_id=user.id,
                created_at=otp.utc_now(),
                access_token_hash=hashlib.sha256(old_token.encode()).digest(),
                refresh_token_hash=hashlib.sha256(b"legacy-refresh").digest(),
                access_expires_at=otp.utc_now() + timedelta(minutes=15),
                expires_at=otp.utc_now() + timedelta(days=7),
            )
        )
    assert (
        client.post(AUTH + "/login", json={"email": address, "password": PASSWORD}).status_code
        == 401
    )
    assert (
        client.post(AUTH + "/password/forgot/request", json={"email": address}).status_code == 200
    )
    assert (
        client.post(
            AUTH + "/password/forgot/verify",
            json={"email": address, "otp": "000000" if codes[-1] != "000000" else "000001"},
        ).status_code
        == 401
    )
    grant = client.post(AUTH + "/password/forgot/verify", json={"email": address, "otp": codes[-1]})
    assert grant.status_code == 200
    token = grant.json()["resetToken"]
    assert (
        client.post(
            AUTH + "/password/forgot/complete",
            json={"resetToken": token, "newPassword": "new-safe-password"},
        ).status_code
        == 204
    )
    assert (
        client.post(
            AUTH + "/password/forgot/complete",
            json={"resetToken": token, "newPassword": "again-safe-password"},
        ).status_code
        == 401
    )
    assert (
        client.get(AUTH + "/me", headers={"Authorization": "Bearer " + old_token}).status_code
        == 401
    )
    assert (
        client.post(
            AUTH + "/login", json={"email": address, "password": "new-safe-password"}
        ).status_code
        == 200
    )
    assert (
        client.post(AUTH + "/login", json={"email": address, "password": PASSWORD}).status_code
        == 401
    )

    advance(60)
    assert (
        client.post(AUTH + "/password/forgot/request", json={"email": address}).status_code == 200
    )
    expiring = client.post(
        AUTH + "/password/forgot/verify", json={"email": address, "otp": codes[-1]}
    ).json()["resetToken"]
    advance(300)
    assert (
        client.post(
            AUTH + "/password/forgot/complete",
            json={"resetToken": expiring, "newPassword": "another-password"},
        ).status_code
        == 401
    )


def test_registration_rolls_back_when_session_creation_fails(auth_flow, monkeypatch):
    client, engine, address, codes, _ = auth_flow
    assert register(client, address).status_code == 200
    original = Session.add

    def fail_session(db, instance, **kwargs):
        if isinstance(instance, AuthSession):
            raise SQLAlchemyError("session creation failed")
        return original(db, instance, **kwargs)

    with monkeypatch.context() as changes:
        changes.setattr(Session, "add", fail_session)
        assert verify_register(client, address, codes[-1]).status_code == 503
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == address)) is None
    assert verify_register(client, address, codes[-1]).status_code == 200


def test_unknown_reset_account_does_not_send_email(auth_flow):
    client, _, address, codes, _ = auth_flow
    assert (
        client.post(AUTH + "/password/forgot/request", json={"email": address}).status_code == 200
    )
    assert codes == []
