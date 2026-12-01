import os
import secrets
from pathlib import Path

SITE_ROOT = Path("/home/orangepi/voice-site")
DATA_DIR = SITE_ROOT / "data"
AUDIO_DIR = DATA_DIR / "audio"
STATIC_DIR = SITE_ROOT / "static"
DB_PATH = DATA_DIR / "voice_tags.db"
SECRET_PATH = DATA_DIR / ".secret_key"

DATA_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

ADMIN_PASSWORD = os.environ.get("VOICE_ADMIN_PASSWORD", "orangepi")
COOKIE_NAME = "voice_admin_session"
SESSION_TTL = 7 * 24 * 3600  # 7 days

_default_cors_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_extra_cors_origins = [
    origin.strip()
    for origin in os.environ.get("VOICE_CORS_ORIGINS", "").split(",")
    if origin.strip()
]
CORS_ORIGINS = list(dict.fromkeys(_default_cors_origins + _extra_cors_origins))
CORS_ORIGIN_REGEX = os.environ.get(
    "VOICE_CORS_ORIGIN_REGEX",
    r"^https?://(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}):3000$",
)

if SECRET_PATH.exists():
    SECRET_KEY = SECRET_PATH.read_text(encoding="utf-8").strip().encode("utf-8")
else:
    raw = secrets.token_hex(32)
    SECRET_PATH.write_text(raw, encoding="utf-8")
    os.chmod(SECRET_PATH, 0o600)
    SECRET_KEY = raw.encode("utf-8")

__all__ = [
    "SITE_ROOT",
    "DATA_DIR",
    "AUDIO_DIR",
    "STATIC_DIR",
    "DB_PATH",
    "SECRET_PATH",
    "ADMIN_PASSWORD",
    "COOKIE_NAME",
    "SESSION_TTL",
    "SECRET_KEY",
    "CORS_ORIGINS",
    "CORS_ORIGIN_REGEX",
]
