from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    llm_provider: Literal["claude", "openai", "ollama"] = "claude"

    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o"

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1"
    ollama_api_key: str = ""

    database_url: str = "sqlite:///./data/imagekeeper.db"
    app_version: str = "dev"

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_ENV), ".env"),
        extra="ignore",
    )


settings = Settings()
