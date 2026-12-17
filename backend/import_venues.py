"""Import the venue directory in san.json into the configured local database."""

import json
import re
from pathlib import Path
from unicodedata import normalize
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_engine
from app.identity.models import User
from app.venue.models import Court, Venue

SOURCE = Path(__file__).with_name("san.json")
IMPORT_OWNER_EMAIL = "venue-import@shuttle.invalid"


def identity_part(value: str) -> str:
    return " ".join(normalize("NFC", value).casefold().split())


def full_address(row: dict) -> str:
    address = row["address"].strip(" ,")
    for key in ("district", "city"):
        label = row[key].strip()
        if identity_part(label) not in identity_part(address):
            address = f"{address}, {label}"
    return address


def hour(value: str) -> int:
    match = re.fullmatch(r"(0[0-9]|1[0-9]|2[0-4]):00", value)
    if match is None:
        raise ValueError(f"Unsupported business hours: {value!r}")
    return int(match.group(1))


def import_directory(db: Session, rows: list[dict]) -> tuple[int, int]:
    db.execute(
        insert(User)
        .values(email=IMPORT_OWNER_EMAIL, full_name="Dữ liệu nhập cơ sở sân")
        .on_conflict_do_nothing(index_elements=[User.email])
    )
    owner_id = db.execute(select(User.id).where(User.email == IMPORT_OWNER_EMAIL)).scalar_one()
    venues_added = courts_added = 0
    for row in rows:
        name = row["name"].strip()
        address = full_address(row)
        opening = hour(row["open_time"])
        closing = hour(row["close_time"])
        minimum = row["min_price"]
        maximum = row["max_price"]
        phone = row["phone"].strip()
        contacts = (
            []
            if identity_part(phone).replace(" ", "") == "đangcậpnhật"
            else [re.sub(r"\D", "", part) for part in re.split(r"[–—-]", phone)]
        )
        if not (
            0 <= opening < closing <= 24
            and type(minimum) is int
            and type(maximum) is int
            and 0 < minimum <= maximum
            and all(0 < len(number) <= 20 for number in contacts)
        ):
            raise ValueError(f"Invalid directory data for {name}")

        descriptions = [f"Khoảng giá tham khảo trong dữ liệu cơ sở: {row['price_raw']} đ."]
        if len(contacts) > 1:
            descriptions.append(f"Liên hệ khác: {', '.join(contacts[1:])}.")
        key = f"shuttle/san.json/{identity_part(name)}/{identity_part(row['address'])}"
        venue_id = uuid5(NAMESPACE_URL, key)
        venue = db.scalar(
            insert(Venue)
            .values(
                id=venue_id,
                owner_id=owner_id,
                name=name,
                address=address,
                contact_phone=contacts[0] if contacts else None,
                description=" ".join(descriptions),
                opening_hour=opening,
                closing_hour=closing,
                rating=0,
            )
            .on_conflict_do_nothing(index_elements=[Venue.id])
            .returning(Venue.id)
        )
        court = db.scalar(
            insert(Court)
            .values(
                id=uuid5(NAMESPACE_URL, f"{key}/court"),
                venue_id=venue_id,
                name="Sân đại diện",
                description="Giá tham khảo theo mức thấp nhất của cơ sở.",
                hourly_price_vnd=minimum,
            )
            .on_conflict_do_nothing(index_elements=[Court.id])
            .returning(Court.id)
        )
        venues_added += venue is not None
        courts_added += court is not None
    return venues_added, courts_added


def main() -> None:
    settings = get_settings()
    if settings.app_env != "local" or settings.postgres_host not in {
        "127.0.0.1",
        "localhost",
        "::1",
    }:
        raise SystemExit("The venue directory import requires a loopback development database.")
    rows = json.loads(SOURCE.read_text(encoding="utf-8-sig"))
    with Session(get_engine()) as db, db.begin():
        venues, courts = import_directory(db, rows)
    print(
        f"{settings.postgres_db}: imported {venues} venues and {courts} courts from {len(rows)} records."
    )


if __name__ == "__main__":
    main()
