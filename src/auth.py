import hashlib
import hmac
import time
from typing import Optional

from fastapi import Request

from src.config import COOKIE_NAME, SECRET_KEY, SESSION_TTL
from src.errors import UnauthorizedError


def make_session_token() -> str:
    exp = int(time.time()) + SESSION_TTL
    payload = f"admin:{exp}"
    sig = hmac.new(SECRET_KEY, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"


def verify_session_token(token: Optional[str]) -> bool:
    if not token:
        return False
    parts = token.split(":")
    if len(parts) != 3 or parts[0] != "admin":
        return False
    if not parts[1].isdigit():
        return False
    exp = int(parts[1])
    if exp < time.time():
        return False
    expected = hmac.new(SECRET_KEY, f"{parts[0]}:{parts[1]}".encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts[2])


def is_admin(request: Request) -> bool:
    return verify_session_token(request.cookies.get(COOKIE_NAME))


def require_admin(request: Request):
    if not is_admin(request):
        raise UnauthorizedError("需要管理员登录才能执行此操作")


__all__ = [
    "make_session_token",
    "verify_session_token",
    "is_admin",
    "require_admin",
]
