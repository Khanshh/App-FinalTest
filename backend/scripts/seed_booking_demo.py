"""From backend/: python -m scripts.seed_booking_demo (dedicated local test DB)."""

import json
import os
import secrets
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from pydantic import SecretStr
from sqlalchemy import URL, create_engine, text
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.config import Settings
from app.identity.models import User, UserRole
from app.identity.otp import hash_password, verify_password
from app.reviews.models import Review
from app.venue.models import Court, Venue
from scripts.booking_design_data import seed_design


class DemoSettings(Settings):
    postgres_test_port: int
    postgres_test_db: str
    postgres_test_user: str
    postgres_test_password: SecretStr

    def test_url(self) -> URL:
        if (
            self.postgres_host not in {"localhost", "127.0.0.1", "::1"}
            or not (
                self.postgres_test_db == "shuttle_test"
                or self.postgres_test_db.startswith("shuttle_test_")
            )
            or (self.postgres_test_port, self.postgres_test_db)
            == (self.postgres_port, self.postgres_db)
        ):
            raise ValueError("Expected a dedicated local shuttle_test database")
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_test_user,
            password=self.postgres_test_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_test_port,
            database=self.postgres_test_db,
        )


def demo_id(name):
    return uuid5(NAMESPACE_URL, f"shuttle/test/booking-demo/{name}")


def seed(db, accounts):
    db.execute(text("SELECT pg_advisory_xact_lock(72264291)"))
    for key, account in accounts.items():
        user = db.get(User, demo_id(key))
        if user:
            if user.email != account["email"] or not verify_password(
                account["password"], user.password_hash
            ):
                raise ValueError("Existing demo account differs from local credentials")
            continue
        db.add(
            User(
                id=demo_id(key),
                email=account["email"],
                password_hash=hash_password(account["password"]),
            )
        )
        db.flush()
        db.add(UserRole(user_id=demo_id(key), role_code="CUSTOMER"))
    if db.get(Venue, demo_id("venue")):
        return
    db.add(Venue(id=demo_id("venue"), name="Cơ sở mẫu lịch đặt", owner_id=demo_id("B")))
    db.flush()
    db.add(
        Court(
            id=demo_id("court"),
            venue_id=demo_id("venue"),
            name="Sân mẫu 1",
            hourly_price_vnd=100000,
        )
    )
    db.flush()
    now = datetime.now(UTC).replace(second=0, microsecond=0)
    cases = [
        ("A-UPCOMING", "A", "CONFIRMED", 7),
        ("A-UNPAID", "A", "PENDING_PAYMENT", 8),
        ("A-TO-REVIEW", "A", "CONFIRMED", -1),
        ("A-REVIEWED", "A", "CONFIRMED", -2),
        ("A-PAST-UNPAID", "A", "PENDING_PAYMENT", -3),
        ("A-CANCELLED", "A", "CANCELLED", 9),
        ("B-TO-REVIEW", "B", "CONFIRMED", -4),
    ]
    for code, customer, status, days in cases:
        start = now + timedelta(days=days)
        db.add(
            Booking(
                id=demo_id(code),
                booking_code=f"DEMO-{code}",
                customer_id=demo_id(customer),
                court_id=demo_id("court"),
                start_at=start,
                end_at=start + timedelta(minutes=90),
                status=status,
                cancelled_at=now if status == "CANCELLED" else None,
            )
        )
    db.flush()
    db.add(
        Review(
            booking_id=demo_id("A-REVIEWED"),
            author_id=demo_id("A"),
            rating=4,
            comment="Sân sạch, đèn sáng.",
            is_anonymous=True,
        )
    )


def main():
    url = DemoSettings().test_url()
    credentials = Path(__file__).resolve().parents[1] / "target" / "booking-demo.json"
    credentials.parent.mkdir(exist_ok=True)
    if not credentials.exists():
        accounts = {
            key: {
                "email": f"shuttlebookingdemo{key.lower()}@gmail.com",
                "password": secrets.token_urlsafe(18),
            }
            for key in ("A", "B")
        }
        with credentials.open("x", encoding="utf-8") as file:
            json.dump(accounts, file, indent=2)
    accounts = json.loads(credentials.read_text(encoding="utf-8"))
    if "HTML" not in accounts:
        accounts["HTML"] = {
            "email": "shuttlebookingdesign@gmail.com",
            "password": secrets.token_urlsafe(18),
        }
        with tempfile.NamedTemporaryFile(
            "w", dir=credentials.parent, delete=False, encoding="utf-8"
        ) as output:
            json.dump(accounts, output, indent=2)
        os.replace(output.name, credentials)
    os.environ.setdefault(
        "MEDIA_STORAGE_DIR", str(Path(tempfile.gettempdir()) / "shuttle-booking-swagger-media")
    )
    engine = create_engine(url)
    try:
        with Session(engine) as db, db.begin():
            seed(db, accounts)
            seed_design(db, demo_id("HTML"), demo_id("B"))
    finally:
        engine.dispose()
    print(f"Booking demo ready in {url.database}. Local login details: {credentials}")


if __name__ == "__main__":
    main()
