"""Operator commands for the shared Docker server only."""

import argparse
import json
from tempfile import TemporaryFile

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_engine
from app.media.storage import asset_path
from import_venues import SOURCE, import_directory


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["check", "import-venues"])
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
    with TemporaryFile(dir=asset_path(".media-check").parent):
        pass


if __name__ == "__main__":
    main()
