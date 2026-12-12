from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVER_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = SERVER_ROOT.parent


class Settings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash-lite"
    gemini_fallback_model: str = "gemini-2.5-flash-lite"
    datalab_api_key: str = ""
    datalab_api_url: str = "https://www.datalab.to/api/v1/convert"
    datalab_mode: str = "lite"
    datalab_poll_interval_seconds: float = 1.0
    datalab_timeout_seconds: float = 180.0
    resume_storage_dir: str = "storage/resumes"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(SERVER_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def storage_path(self) -> Path:
        raw_path = Path(self.resume_storage_dir)
        resolved = raw_path if raw_path.is_absolute() else SERVER_ROOT / raw_path
        resolved.mkdir(parents=True, exist_ok=True)
        return resolved

    @property
    def is_gemini_configured(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key and key != "your_gemini_api_key_here")

    @property
    def is_datalab_configured(self) -> bool:
        key = self.datalab_api_key.strip()
        return bool(key and key != "your_datalab_api_key_here")


settings = Settings()
