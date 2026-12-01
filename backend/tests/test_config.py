import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
<<<<<<< HEAD
=======
from sqlalchemy.engine import make_url
>>>>>>> origin/develop

from app.core.config import Settings, get_settings
from app.main import create_app


<<<<<<< HEAD
def test_invalid_database_url_is_rejected():
    with pytest.raises(ValidationError):
        Settings(database_url="sqlite:///local.db", _env_file=None)


def test_missing_database_url_is_rejected(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
=======
def test_invalid_port_is_rejected():
    with pytest.raises(ValidationError):
        Settings(postgres_port=65536, _env_file=None)


def test_missing_database_config_is_rejected(monkeypatch):
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
>>>>>>> origin/develop
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


<<<<<<< HEAD
=======
def test_password_special_characters_are_not_lost():
    settings = Settings(postgres_password="p@ss:/?#%$'\\", _env_file=None)
    assert settings.database_url.password == "p@ss:/?#%$'\\"
    assert "p@ss" not in str(settings.database_url)
    assert make_url(settings.database_url.render_as_string(hide_password=False)).password == (
        "p@ss:/?#%$'\\"
    )


>>>>>>> origin/develop
def test_production_disables_docs(monkeypatch):
    monkeypatch.setenv("APP_ENV", "prod")
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as client:
            assert client.get("/docs").status_code == 404
            assert client.get("/openapi.json").status_code == 404
    finally:
        get_settings.cache_clear()
