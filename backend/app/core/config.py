from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

PROJECT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    fcm_credentials_file: Path | None = None
    app_env: Literal["local", "test", "prod"] = "local"
    otp_smtp_user: str = ""
    otp_smtp_password: SecretStr = SecretStr("")
    otp_hmac_key: SecretStr = SecretStr("")
    payment_mb_account_number: str = Field(default="", pattern=r"^(?:[0-9]{1,32})?$")
    payment_mb_recipient_name: str = Field(default="", max_length=100)
    sepay_webhook_secret: SecretStr = SecretStr("")
    payment_reference_prefix: str = Field(default="SHT", pattern=r"^[A-Z]{2,5}$")
    media_storage_dir: Path = Path.home() / ".local" / "share" / "shuttle" / "media"
    postgres_host: str = Field(min_length=1)
    postgres_port: int = Field(ge=1, le=65535)
    postgres_db: str = Field(min_length=1)
    postgres_user: str = Field(min_length=1)
    postgres_password: SecretStr = Field(min_length=1)

    @property
    def database_url(self) -> URL:
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
