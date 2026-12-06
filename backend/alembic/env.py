from logging.config import fileConfig

from sqlalchemy import create_engine, pool

from alembic import context
from app.core.config import get_settings
from app.core.database import Base
from app.identity import models  # noqa: F401 — register model metadata
from app.chat import models as chat_models  # noqa: F401 — register model metadata
from app.media import models as media_models  # noqa: F401 — register model metadata
from app.venue import models as venue_models  # noqa: F401 — register model metadata

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)

# Import future domain model modules here before using --autogenerate.
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=get_settings().database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(get_settings().database_url, poolclass=pool.NullPool)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
