import sys
from pathlib import Path
from unittest.mock import MagicMock

import pytest

import server
from app.core.config import Settings


@pytest.fixture
def settings(monkeypatch):
    settings = Settings(
        _env_file=None,
        app_env="prod",
        postgres_host="postgres",
        postgres_port=5432,
        postgres_user="test",
        postgres_db="test",
        postgres_password="test",
        otp_smtp_user="sender@example.invalid",
        otp_smtp_password="smtp-placeholder",
        otp_hmac_key="a" * 32,
        payment_mb_account_number="0123456789",
        payment_mb_recipient_name="TEST",
        sepay_webhook_secret="webhook-placeholder",
    )
    monkeypatch.setattr(server, "get_settings", lambda: settings)
    monkeypatch.setattr(sys, "argv", ["server.py", "status"])
    monkeypatch.setenv("SEPAY_MODE", "test")
    return settings


@pytest.mark.parametrize("mode", ["unverified", "unknown", "test", "live"])
def test_status_reports_only_declared_mode(settings, mode, monkeypatch, capsys):
    monkeypatch.setenv("SEPAY_MODE", mode)
    monkeypatch.setattr(server, "check_database", lambda **kwargs: None)
    if mode in ("test", "live"):
        server.main()
    else:
        with pytest.raises(SystemExit):
            server.main()
    output = capsys.readouterr()
    assert "FCM: disabled" in output.out
    assert "declared mode: " + (mode if mode != "unknown" else "unverified") in output.out
    for value in ("smtp-placeholder", "webhook-placeholder", "0123456789", "sender@"):
        assert value not in output.out + output.err


def test_invalid_firebase_file_blocks_startup(settings, monkeypatch):
    settings.fcm_credentials_file = Path("/missing")
    monkeypatch.setattr(sys, "argv", ["server.py", "check"])
    monkeypatch.setattr(server, "configured", lambda: False)
    with pytest.raises(SystemExit):
        server.main()


def test_reject_partial_payment_settings(settings):
    settings.payment_mb_recipient_name = ""
    with pytest.raises(SystemExit):
        server.main()


@pytest.mark.parametrize(
    ("revisions", "before", "holds", "allowed"),
    [
        (["0014_merge_owner_applications"], True, None, True),
        (["0014_merge_owner_applications"], False, None, False),
        (["0015_owner_checkout"], True, 1, False),
        (["0016_notification_push"], False, 0, True),
        (["unknown"], True, None, False),
        ([], True, None, False),
        (["0015_owner_checkout", "0016_notification_push"], True, None, False),
    ],
)
def test_migration_guard(monkeypatch, revisions, before, holds, allowed):
    session = MagicMock()
    session.return_value.__enter__.return_value.scalars.return_value.all.return_value = revisions
    monkeypatch.setattr(server, "Session", session)
    monkeypatch.setattr(server, "get_engine", lambda: None)
    pending = MagicMock(return_value=holds)
    monkeypatch.setattr(server, "active_owner_holds", pending)
    if allowed:
        server.check_database(before_upgrade=before)
    else:
        with pytest.raises(SystemExit):
            server.check_database(before_upgrade=before)
    assert pending.called == (holds is not None)
