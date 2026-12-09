import re
import smtplib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Event
from unittest.mock import patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.identity import otp
from app.identity.models import OtpChallenge
from app.main import create_app

PATH = "/api/v1/auth/register/request"


def test_invalid_email():
    with TestClient(create_app()) as client:
        for email in ("a@example.com", "a@gmail.com.example", "@gmail.com", "a\nb@gmail.com"):
            response = client.post(PATH, json={"email": email, "password": "safe-passphrase"})
            assert response.status_code == 422
            assert response.json()["fieldErrors"][0]["field"] == "email"


def test_password_hash_and_public_validation():
    encoded = otp.hash_password("đủ tám ký tự")
    assert encoded != "đủ tám ký tự"
    assert otp.verify_password("đủ tám ký tự", encoded)
    assert not otp.verify_password("wrong password", encoded)
    assert not otp.verify_password("anything", None)
    with TestClient(create_app()) as client:
        response = client.post(PATH, json={"email": "player@gmail.com", "password": "short"})
        assert response.status_code == 422
        assert response.json()["fieldErrors"][0]["field"] == "password"
        response = client.post(
            "/api/v1/auth/password/forgot/complete",
            json={"resetToken": "invalid", "newPassword": "short"},
        )
        assert response.status_code == 422


def test_auth_contract_exposes_password_flows_without_otp_login():
    with TestClient(create_app()) as client:
        paths = client.get("/openapi.json").json()["paths"]
    assert all(
        path in paths
        for path in (
            "/api/v1/auth/register/request",
            "/api/v1/auth/register/verify",
            "/api/v1/auth/login",
            "/api/v1/auth/password/forgot/request",
            "/api/v1/auth/password/forgot/verify",
            "/api/v1/auth/password/forgot/complete",
        )
    )
    assert "/api/v1/auth/otp/request" not in paths
    assert "/api/v1/auth/otp/verify" not in paths


@pytest.mark.integration
def test_request_and_resend(test_database_url, monkeypatch):
    address = f"{uuid4().hex}@gmail.com"
    alias = address.replace("@", "+tag@")
    settings = get_settings().model_copy(
        update={
            "otp_smtp_user": "sender@gmail.com",
            "otp_smtp_password": SecretStr("smtp-test"),
            "otp_hmac_key": SecretStr("x" * 32),
        }
    )
    engine = create_engine(test_database_url)
    app = create_app()

    def database():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = database
    app.dependency_overrides[get_settings] = lambda: settings
    now = datetime.now(UTC)
    monkeypatch.setattr(otp, "utc_now", lambda: now)
    entered = Event()
    release = Event()

    def hold_delivery(message):
        entered.set()
        assert release.wait(10)

    query = (
        select(OtpChallenge)
        .where(OtpChallenge.target_email == address)
        .order_by(OtpChallenge.created_at)
    )
    try:
        with TestClient(app) as client, patch.object(smtplib, "SMTP_SSL") as transport:
            smtp = transport.return_value.__enter__.return_value
            smtp.send_message.side_effect = hold_delivery
            with ThreadPoolExecutor(max_workers=1) as pool:
                first = pool.submit(
                    client.post, PATH, json={"email": alias.upper(), "password": "safe-passphrase"}
                )
                try:
                    assert entered.wait(10)
                    assert (
                        client.post(
                            PATH, json={"email": address, "password": "safe-passphrase"}
                        ).status_code
                        == 429
                    )
                finally:
                    release.set()
                response = first.result()
            assert response.status_code == 200
            assert response.json() == {"expiresInSeconds": 300, "resendAfterSeconds": 60}
            smtp.login.assert_called_once_with("sender@gmail.com", "smtp-test")
            message = smtp.send_message.call_args.args[0]
            assert message["To"] == alias
            code = re.search(r"\b[0-9]{6}\b", message.get_content()).group()
            with Session(engine) as session, session.begin():
                old = session.scalars(query).one()
                assert old.verifier == otp.otp_verifier(b"x" * 32, old.id, code)
                assert old.purpose == "register"
                assert otp.verify_password("safe-passphrase", old.pending_password_hash)
                assert old.expires_at == now + timedelta(minutes=5)
                old.attempt_count = 2
            now += timedelta(seconds=59)
            response = client.post(PATH, json={"email": address, "password": "safe-passphrase"})
            assert response.status_code == 429
            assert response.headers["Retry-After"] == "1"
            assert smtp.send_message.call_count == 1

            now += timedelta(seconds=1)
            smtp.send_message.side_effect = smtplib.SMTPException("private detail")
            response = client.post(PATH, json={"email": address, "password": "safe-passphrase"})
            assert response.status_code == 503
            assert "private detail" not in response.text
            with Session(engine) as session:
                old = session.scalars(query).one()
                assert old.consumed_at is None
                assert old.attempt_count == 2

            smtp.send_message.side_effect = None
            assert (
                client.post(
                    PATH, json={"email": address, "password": "safe-passphrase"}
                ).status_code
                == 200
            )
            with Session(engine) as session:
                old, new = session.scalars(query).all()
                assert old.consumed_at == now
                assert new.consumed_at is None
                assert new.attempt_count == 2
                assert new.expires_at == now + timedelta(minutes=5)
    finally:
        with engine.begin() as connection:
            connection.execute(delete(OtpChallenge).where(OtpChallenge.target_email == address))
        engine.dispose()
