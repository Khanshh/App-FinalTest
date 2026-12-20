"""Operator commands for the shared Docker server only."""

import argparse
import json
import os
from tempfile import TemporaryFile

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.booking.manual_payment import active_owner_holds
from app.core.config import get_settings
from app.core.database import get_engine
from app.identity.sessions import utc_now
from app.media.storage import asset_path
from app.notifications.push import configured
from import_venues import SOURCE, import_directory


def check_database(*, before_upgrade: bool) -> None:
    head = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
    allowed = {head}
    if before_upgrade:
        allowed.update({"0014_merge_owner_applications", "0015_owner_checkout"})
    with Session(get_engine()) as db:
        db.execute(text("SET TRANSACTION READ ONLY"))
        versions = db.scalars(text("SELECT version_num FROM alembic_version")).all()
        if len(versions) != 1 or versions[0] not in allowed:
            raise SystemExit("Unexpected database revision. Stop and inspect alembic current.")
        print(f"Alembic: {versions[0]} (image head: {head})")
        if versions[0] != "0014_merge_owner_applications" and active_owner_holds(db, utc_now()):
            raise SystemExit("Reconcile pending owner transfers before changing checkout.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["check", "preflight", "status", "import-venues"])
    args = parser.parse_args()
    settings = get_settings()
    if settings.app_env != "prod" or settings.postgres_host != "postgres":
        parser.error("Expected APP_ENV=prod and POSTGRES_HOST=postgres")
    if args.command == "import-venues":
        rows = json.loads(SOURCE.read_text(encoding="utf-8-sig"))
        with Session(get_engine()) as db, db.begin():
            venues, courts = import_directory(db, rows)
        print(f"Imported {venues} venues and {courts} courts")
        return

    if len(settings.otp_hmac_key.get_secret_value().strip().encode()) < 32:
        parser.error("OTP_HMAC_KEY requires at least 32 bytes")
    if (
        not settings.otp_smtp_user.strip()
        or not settings.otp_smtp_password.get_secret_value().strip()
    ):
        parser.error("Missing SMTP credentials")
    payment = (
        settings.payment_mb_account_number,
        settings.payment_mb_recipient_name.strip(),
        settings.sepay_webhook_secret.get_secret_value().strip(),
    )
    if any(payment) and not all(payment):
        parser.error("Configure both MB account fields and the SePay secret together")
    if settings.fcm_credentials_file and not configured():
        parser.error("FCM credentials are unreadable or invalid for the backend user")
    if args.command != "status":
        with TemporaryFile(dir=asset_path(".media-check").parent):
            pass
    if args.command == "check":
        return

    check_database(before_upgrade=args.command == "preflight")
    mode = os.getenv("SEPAY_MODE", "unverified")
    if mode not in {"live", "test"}:
        mode = "unverified"
    print("OTP: configured (SMTP delivery not tested)")
    print("FCM:", "credentials loaded" if settings.fcm_credentials_file else "disabled")
    print("SePay:", "configured" if all(payment) else "disabled", "| declared mode:", mode)
    if all(payment) and mode == "unverified":
        parser.error("Verify the webhook in SePay, then declare SEPAY_MODE=test or live")


if __name__ == "__main__":
    main()
