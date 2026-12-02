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

from app.core.config import get_settings
from app.core.database import get_db
from app.identity import otp
from app.identity.models import AuthSession, OtpChallenge, User, UserRole
from app.main import create_app

pytestmark = pytest.mark.integration
PATH = "/api/v1/auth/otp/"


def test_refresh_and_logout_only_current_device(login_flow, monkeypatch):
    send, verify, advance, codes, _, address, client = login_flow
    monkeypatch.setattr("app.identity.sessions.utc_now", otp.utc_now)
    assert send().is_success
    first = verify(codes[-1]).json()
    advance(60)
    assert send().is_success
    second = verify(codes[-1]).json()

    def me(token):
        return client.get("/api/v1/auth/me", headers={"Authorization": "Bearer " + token})

    refresh = {"refreshToken": first["refreshToken"]}
    assert me(first["accessToken"]).json()["email"] == address
    advance(840)
    assert me(first["accessToken"]).status_code == 401
    renewed = client.post("/api/v1/auth/refresh", json=refresh).json()
    assert renewed["refreshTokenExpiresAt"] == first["refreshTokenExpiresAt"]
    assert me(renewed["accessToken"]).is_success
    assert client.post("/api/v1/auth/logout", json=refresh).status_code == 204
    assert client.post("/api/v1/auth/logout", json=refresh).status_code == 204
    assert me(renewed["accessToken"]).status_code == 401
    assert client.post("/api/v1/auth/refresh", json=refresh).status_code == 401
    assert me(second["accessToken"]).is_success
    advance(7 * 86400)
    assert (
        client.post(
            "/api/v1/auth/refresh", json={"refreshToken": second["refreshToken"]}
        ).status_code
        == 401
    )


@pytest.fixture
def login_flow(test_database_url, monkeypatch):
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
    try:
        with TestClient(app) as client:

            def send():
                return client.post(PATH + "request", json={"email": address})

            def verify(code):
                return client.post(
                    PATH + "verify", json={"email": address.replace("@", "+alias@"), "otp": code}
                )

            yield send, verify, advance, codes, engine, address, client
    finally:
        with engine.begin() as conn:
            conn.execute(delete(OtpChallenge).where(OtpChallenge.target_email == address))
            users = select(User.id).where(User.email == address)
            conn.execute(delete(AuthSession).where(AuthSession.user_id.in_(users)))
            conn.execute(delete(UserRole).where(UserRole.user_id.in_(users)))
            conn.execute(delete(User).where(User.email == address))
        engine.dispose()


def test_one_use_and_repeat_login(login_flow):
    send, verify, advance, codes, engine, address, _ = login_flow
    assert send().status_code == 200
    barrier = Barrier(2)

    def race(_):
        barrier.wait(timeout=5)
        return verify(codes[-1])

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(race, range(2)))
    assert sorted(r.status_code for r in responses) == [200, 401]
    success = next(r for r in responses if r.status_code == 200)
    assert success.headers["Cache-Control"] == "no-store"
    data = success.json()
    user_id = UUID(data["userId"])
    assert data["email"] == address
    with Session(engine) as db:
        session = db.scalars(select(AuthSession).where(AuthSession.user_id == user_id)).one()
        assert session.access_token_hash == hashlib.sha256(data["accessToken"].encode()).digest()
        assert session.refresh_token_hash == hashlib.sha256(data["refreshToken"].encode()).digest()
        assert session.access_expires_at - session.created_at == timedelta(minutes=15)
        assert session.expires_at - session.created_at == timedelta(days=7)
        assert db.scalars(select(UserRole.role_code).where(UserRole.user_id == user_id)).all() == [
            "CUSTOMER"
        ]
    advance(60)
    assert send().status_code == 200
    second = verify(codes[-1]).json()
    assert second["userId"] == data["userId"]
    assert second["refreshToken"] != data["refreshToken"]


def test_lock_across_resend_and_expiry(login_flow):
    send, verify, advance, codes, engine, address, _ = login_flow
    assert verify("000000").status_code == 401
    assert send().status_code == 200
    wrong = "000001" if codes[-1] == "000000" else "000000"
    for _ in range(4):
        assert verify(wrong).status_code == 401
    advance(60)
    old = codes[-1]
    assert send().status_code == 200
    fifth = verify(old)
    assert fifth.status_code == 429 and fifth.headers["Retry-After"] == "900"
    advance(899)
    for response in (verify(codes[-1]), send()):
        assert response.status_code == 429 and response.headers["Retry-After"] == "1"
    advance(1)
    assert send().status_code == 200
    advance(300)
    assert verify(codes[-1]).status_code == 401
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == address)) is None
    assert send().status_code == 200
    assert verify(codes[-1]).status_code == 200


def test_session_failure_leaves_code_usable(login_flow, monkeypatch):
    send, verify, _, codes, engine, address, _ = login_flow
    assert send().status_code == 200
    original = Session.add

    def fail_session(db, instance, **kwargs):
        if isinstance(instance, AuthSession):
            raise SQLAlchemyError("session creation failed")
        return original(db, instance, **kwargs)

    with monkeypatch.context() as changes:
        changes.setattr(Session, "add", fail_session)
        assert verify(codes[-1]).status_code == 503
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == address)) is None
    assert verify(codes[-1]).status_code == 200
