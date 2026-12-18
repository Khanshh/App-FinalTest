from logging.config import fileConfig

from sqlalchemy import Table, create_engine, event, pool

from alembic import context
from app.account import models as account_models  # noqa: F401
from app.booking import models as booking_models  # noqa: F401
from app.chat import models as chat_models  # noqa: F401
from app.core.config import get_settings
from app.core.database import Base
from app.identity import models  # noqa: F401 — register model metadata
from app.media import models as media_models  # noqa: F401
from app.notifications import models as notification_models  # noqa: F401
from app.ownerapplication import models as owner_application_models  # noqa: F401
from app.reviews import models as review_models  # noqa: F401
from app.venue import models as venue_models  # noqa: F401

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def stage_existing_venues(table: Table, _connection, **_kwargs) -> None:
    # Both released branches create "venues". Preserve their original revisions by
    # moving the first table aside only while upgrading through the reconciliation.
    if table.name != "venues":
        return
    script = context.get_context().script
    target = context.get_revision_argument()
    if not any(
        rev.revision == "0008_merge_venue_chat" for rev in script.iterate_revisions(target, "base")
    ):
        return

    creating_search_table = "address" in table.c
    legacy_table = "venues_chat_legacy" if creating_search_table else "venues_search_legacy"
    address_check = "NOT EXISTS" if creating_search_table else "EXISTS"
    context.execute(
        f"""
        DO $$
        BEGIN
            IF to_regclass('venues') IS NOT NULL AND {address_check} (
                SELECT 1 FROM pg_attribute
                WHERE attrelid = to_regclass('venues') AND attname = 'address' AND NOT attisdropped
            ) THEN
                ALTER TABLE venues RENAME TO {legacy_table};
                ALTER TABLE {legacy_table}
                    RENAME CONSTRAINT venues_pkey TO {legacy_table}_pkey;
            END IF;
        END
        $$;
        """
    )


def stage_existing_applications(table: Table, _connection, **_kwargs) -> None:
    # Both published 0008 revisions create owner_applications. Keep the first
    # table and its foreign keys intact until the 0014 reconciliation.
    if table.name != "owner_applications":
        return
    script = context.get_context().script
    if not any(
        rev.revision == "0014_merge_owner_applications"
        for rev in script.iterate_revisions(context.get_revision_argument(), "base")
    ):
        return
    creating_admin = "facility_name" in table.c
    existing_column = "venue_name" if creating_admin else "facility_name"
    legacy = "owner_mobile_legacy" if creating_admin else "owner_admin_legacy"
    context.execute(
        f"""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_attribute
                WHERE attrelid = to_regclass('owner_applications')
                  AND attname = '{existing_column}' AND NOT attisdropped
            ) THEN
                ALTER TABLE owner_applications RENAME TO {legacy};
                ALTER TABLE {legacy} RENAME CONSTRAINT owner_applications_pkey
                    TO {legacy}_pkey;
            END IF;
        END
        $$;
        """
    )


def run_migrations() -> None:
    event.listen(Table, "before_create", stage_existing_venues)
    event.listen(Table, "before_create", stage_existing_bookings)
    event.listen(Table, "before_create", stage_existing_applications)
    try:
        with context.begin_transaction():
            context.run_migrations()
    finally:
        event.remove(Table, "before_create", stage_existing_venues)
        event.remove(Table, "before_create", stage_existing_bookings)
        event.remove(Table, "before_create", stage_existing_applications)


def stage_existing_bookings(table: Table, _connection, **_kwargs) -> None:
    if table.name != "bookings":
        return
    script = context.get_context().script
    if not any(
        rev.revision == "0012_merge_booking_payments"
        for rev in script.iterate_revisions(context.get_revision_argument(), "base")
    ):
        return
    creates_payment = "user_id" in table.c
    legacy = "bookings_reviews_legacy" if creates_payment else "bookings_payments_legacy"
    existing_column = "customer_id" if creates_payment else "user_id"
    context.execute(
        f"""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_attribute
                WHERE attrelid = to_regclass('bookings')
                    AND attname = '{existing_column}' AND NOT attisdropped
            ) THEN
                ALTER TABLE bookings RENAME TO {legacy};
                ALTER TABLE {legacy} RENAME CONSTRAINT bookings_pkey TO {legacy}_pkey;
                ALTER TABLE {legacy} RENAME CONSTRAINT bookings_booking_code_key
                    TO {legacy}_booking_code_key;
            END IF;
        END
        $$;
        """
    )


def run_migrations_offline() -> None:
    context.configure(
        url=get_settings().database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(get_settings().database_url, poolclass=pool.NullPool)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
