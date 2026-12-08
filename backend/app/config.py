"""Application settings, read from environment variables (see .env.example)."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str
    jwt_access_ttl_min: int = 30
    jwt_refresh_ttl_days: int = 30

    google_client_id: str = ""  # empty = Google sign-in disabled

    telegram_bot_token: str = ""  # later (SPEC §8)
    telegram_bot_username: str = ""

    llm_provider: Literal["groq", "gemini"] = "groq"
    llm_api_key: str = ""

    media_dir: str = "/data/media"
    detector_weights: str = "/data/weights/detector.pt"

    cors_origins: str = "http://localhost:5173"  # comma-separated
    public_web_url: str = "http://localhost:5173"  # used to build invite links
    default_timezone: str = "Asia/Almaty"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Settings are read once and cached for the whole process."""
    return Settings()
