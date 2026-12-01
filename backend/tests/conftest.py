import os
<<<<<<< HEAD

# Unit tests never connect to this placeholder. Integration tests require an explicit URL.
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@127.0.0.1:1/test")
os.environ.setdefault("APP_ENV", "test")
=======
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy import URL

# Unit tests never connect to these placeholders; integration uses the real app config.
if os.environ.get("RUN_POSTGRES_TESTS") != "1":
    os.environ.setdefault("POSTGRES_HOST", "127.0.0.1")
    os.environ.setdefault("POSTGRES_PORT", "1")
    os.environ.setdefault("POSTGRES_DB", "unit_test")
    os.environ.setdefault("POSTGRES_USER", "unit_test")
    os.environ.setdefault("POSTGRES_PASSWORD", "unit_test")
os.environ.setdefault("APP_ENV", "test")


@pytest.fixture
def test_database_url():
    if os.environ.get("RUN_POSTGRES_TESTS") != "1":
        pytest.skip("Set RUN_POSTGRES_TESTS=1 to use the dedicated PostgreSQL test database")
    values = dotenv_values(Path(__file__).resolve().parents[2] / ".env")

    def value(name):
        result = os.environ.get(name, values.get(name))
        if not result:
            pytest.fail(f"Missing {name} for PostgreSQL integration tests")
        return result

    host = value("POSTGRES_HOST")
    port = int(value("POSTGRES_TEST_PORT"))
    database = value("POSTGRES_TEST_DB")
    if database != "shuttle_test" and not database.startswith("shuttle_test_"):
        pytest.fail("Test database name must be shuttle_test or start with shuttle_test_")
    from app.core.config import Settings

    app = Settings()
    if (host, port, database) == (app.postgres_host, app.postgres_port, app.postgres_db):
        pytest.fail("Test database must not be the effective application database")
    return URL.create(
        "postgresql+psycopg",
        username=value("POSTGRES_TEST_USER"),
        password=value("POSTGRES_TEST_PASSWORD"),
        host=host,
        port=port,
        database=database,
    )
>>>>>>> origin/develop
