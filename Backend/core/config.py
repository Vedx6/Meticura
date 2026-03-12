"""Centralized application settings."""
import os
from pathlib import Path

from dotenv import load_dotenv

# Load Backend/.env relative to this file's location
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


class Settings:
    PROJECT_NAME: str = "Meticura AI Dashboard API"
    API_V1_PREFIX: str = "/api/v1"

    # JWT
    JWT_SECRET: str = os.getenv("JWT_SECRET", "meticura-secret-change-in-production")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "10080"))

    # Supabase
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")

    # LLM
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    LLM_MODEL: str = os.getenv("LLM_MODEL", "gemini-3-flash-preview")

    # GitLab
    GITLAB_WEBHOOK_SECRET: str = os.getenv("GITLAB_WEBHOOK_SECRET", "")
    GITLAB_TOKEN: str = os.getenv("GITLAB_TOKEN", "")
    GITLAB_ORG: str = os.getenv("GITLAB_ORG", "")
    # Custom self-hosted GitLab URL (default: public gitlab.com)
    GITLAB_URL: str = os.getenv("GITLAB_URL", "https://gitlab.com")

    # CORS
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "*")


settings = Settings()
