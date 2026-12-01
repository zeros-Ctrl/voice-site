import logging
import os
import secrets
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

_DEFAULT_SITE_ROOT = Path(__file__).resolve().parent.parent
SITE_ROOT = Path(os.environ.get("VOICE_SITE_ROOT") or _DEFAULT_SITE_ROOT).resolve()
DATA_DIR = SITE_ROOT / "data"
AUDIO_DIR = DATA_DIR / "audio"
STATIC_DIR = SITE_ROOT / "static"
DB_PATH = DATA_DIR / "voice_tags.db"
SECRET_PATH = DATA_DIR / ".secret_key"

DATA_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

VOICE_ENV = os.environ.get("VOICE_ENV", "development").strip().lower() or "development"
DEFAULT_ADMIN_PASSWORD = "orangepi"
_RAW_ADMIN_PASSWORD = os.environ.get("VOICE_ADMIN_PASSWORD")
ADMIN_PASSWORD_EXPLICIT = _RAW_ADMIN_PASSWORD is not None
ADMIN_PASSWORD = (
    _RAW_ADMIN_PASSWORD if _RAW_ADMIN_PASSWORD is not None else DEFAULT_ADMIN_PASSWORD
)

SERVE_LEGACY_SPA = os.environ.get("VOICE_SERVE_LEGACY_SPA", "").strip().lower() in (
    "1",
    "true",
    "yes",
    "on",
)

MIN_FREE_DISK_MB = max(0, int(os.environ.get("VOICE_MIN_FREE_DISK_MB", "200")))

COOKIE_NAME = "voice_admin_session"
SESSION_TTL = 7 * 24 * 3600  # 7 days

_RAW_COOKIE_SECURE = os.environ.get("VOICE_COOKIE_SECURE")
if _RAW_COOKIE_SECURE is None:
    COOKIE_SECURE = VOICE_ENV == "production"
else:
    COOKIE_SECURE = _RAW_COOKIE_SECURE.strip().lower() in ("1", "true", "yes", "on")

LOGIN_RATE_LIMIT_MAX_ATTEMPTS = max(
    1, int(os.environ.get("VOICE_LOGIN_MAX_ATTEMPTS", "8"))
)
LOGIN_RATE_LIMIT_WINDOW_SEC = max(
    1, int(os.environ.get("VOICE_LOGIN_WINDOW_SEC", "60"))
)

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
    try:
        os.chmod(SECRET_PATH, 0o600)
    except OSError:
        pass
    SECRET_KEY = raw.encode("utf-8")


def validate_security_config(
    env: Optional[str] = None,
    password: Optional[str] = None,
    explicit: Optional[bool] = None,
) -> None:
    """Validate admin password policy before accepting traffic."""
    current_env = (VOICE_ENV if env is None else env).strip().lower()
    current_password = ADMIN_PASSWORD if password is None else password
    is_explicit = ADMIN_PASSWORD_EXPLICIT if explicit is None else explicit

    is_weak_or_default = (
        not is_explicit
        or not current_password.strip()
        or current_password == DEFAULT_ADMIN_PASSWORD
    )
    if current_env == "production":
        if is_weak_or_default:
            raise RuntimeError(
                "VOICE_ENV=production 要求显式配置非默认的 VOICE_ADMIN_PASSWORD 环境变量，已拒绝启动。"
            )
    elif is_weak_or_default:
        logger.warning(
            "当前运行在 %s 模式并使用默认管理员密码，部署到生产环境前请设置 VOICE_ENV=production 与自定义 VOICE_ADMIN_PASSWORD。",
            current_env,
        )


__all__ = [
    "SITE_ROOT",
    "DATA_DIR",
    "AUDIO_DIR",
    "STATIC_DIR",
    "DB_PATH",
    "SECRET_PATH",
    "VOICE_ENV",
    "DEFAULT_ADMIN_PASSWORD",
    "ADMIN_PASSWORD",
    "ADMIN_PASSWORD_EXPLICIT",
    "SERVE_LEGACY_SPA",
    "MIN_FREE_DISK_MB",
    "COOKIE_NAME",
    "COOKIE_SECURE",
    "SESSION_TTL",
    "LOGIN_RATE_LIMIT_MAX_ATTEMPTS",
    "LOGIN_RATE_LIMIT_WINDOW_SEC",
    "SECRET_KEY",
    "CORS_ORIGINS",
    "CORS_ORIGIN_REGEX",
    "validate_security_config",
]
