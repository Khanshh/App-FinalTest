import os
import subprocess
import sys
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.core.config import get_settings
from app.core.database import get_engine
from app.main import create_app

BACKEND = Path(__file__).resolve().parents[1]


@pytest.mark.integration
def test_migration_and_readiness_against_postgres(monkeypatch, test_database_url):
    url = test_database_url
    if url == get_settings().database_url:
        pytest.fail("Test and application DATABASE_URL must be different")

    if not all((url.host, url.port, url.database, url.username, url.password)):
        pytest.fail("Test database URL must specify host, port, database, user and password")
    test_config = {
        "POSTGRES_HOST": url.host,
        "POSTGRES_PORT": str(url.port),
        "POSTGRES_DB": url.database,
        "POSTGRES_USER": url.username,
        "POSTGRES_PASSWORD": url.password,
    }
    env = {**os.environ, **test_config, "APP_ENV": "test"}
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND,
        env=env,
        check=True,
    )
    engine = create_engine(url)
    try:
        with engine.connect() as connection:
            head = ScriptDirectory.from_config(
                Config(str(BACKEND / "alembic.ini"))
            ).get_current_head()
            assert (
                connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
                == head
            )
    finally:
        engine.dispose()

    for name, value in test_config.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    get_engine.cache_clear()
    try:
        with TestClient(create_app()) as client:
            assert client.get("/api/v1/health/ready").json() == {"status": "ok"}
    finally:
        get_settings.cache_clear()
