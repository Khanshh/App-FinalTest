import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import get_settings
from app.core.database import get_engine
from app.main import create_app

BACKEND = Path(__file__).resolve().parents[1]


@pytest.mark.integration
def test_migration_and_readiness_against_postgres(monkeypatch):
    test_url = os.environ.get("TEST_DATABASE_URL")
    if not test_url:
        pytest.skip("Set TEST_DATABASE_URL to a dedicated PostgreSQL test database")
    url = make_url(test_url)
    if url.drivername != "postgresql+psycopg" or url.database != "shuttle_test":
        pytest.fail("TEST_DATABASE_URL must use psycopg and the dedicated shuttle_test database")
    if test_url == os.environ.get("DATABASE_URL"):
        pytest.fail("Test and application DATABASE_URL must be different")

    env = {**os.environ, "DATABASE_URL": test_url, "APP_ENV": "test"}
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND,
        env=env,
        check=True,
    )
    engine = create_engine(test_url)
    try:
        with engine.connect() as connection:
            assert connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one() == ("0001_foundation")
    finally:
        engine.dispose()

    monkeypatch.setenv("DATABASE_URL", test_url)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    get_engine.cache_clear()
    try:
        with TestClient(create_app()) as client:
            assert client.get("/api/v1/health/ready").json() == {"status": "ok"}
    finally:
        get_settings.cache_clear()
