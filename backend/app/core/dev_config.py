from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings

from app.core.config import Settings


class DevSettings(BaseSettings):
    # Launcher settings must not affect the FastAPI import or standalone Uvicorn.
    model_config = Settings.model_config

    app_env: Literal["local", "test", "prod"] = "local"
    ngrok_enabled: bool = False
    ngrok_domain: str = ""
    ngrok_port: int = Field(default=8080, ge=1, le=65535)
