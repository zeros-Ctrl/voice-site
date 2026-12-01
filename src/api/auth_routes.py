import hmac
import threading
import time
from typing import Dict, List

from fastapi import APIRouter, Request, Response

import src.config as config
from src.auth import is_admin, make_session_token
from src.errors import ForbiddenError, TooManyRequestsError
from src.schemas import LoginRequest

router = APIRouter()

_rate_limit_lock = threading.Lock()
_failed_login_attempts: Dict[str, List[float]] = {}
_MAX_TRACKED_IPS = 1024


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _prune_window(timestamps: List[float], cutoff: float) -> List[float]:
    return [ts for ts in timestamps if ts > cutoff]


def _check_login_rate_limit(ip: str) -> None:
    now = time.monotonic()
    cutoff = now - config.LOGIN_RATE_LIMIT_WINDOW_SEC
    with _rate_limit_lock:
        recent = _prune_window(_failed_login_attempts.get(ip, []), cutoff)
        if recent:
            _failed_login_attempts[ip] = recent
        else:
            _failed_login_attempts.pop(ip, None)
        if len(recent) >= config.LOGIN_RATE_LIMIT_MAX_ATTEMPTS:
            raise TooManyRequestsError("管理员登录尝试过于频繁，请稍后再试")


def _record_failed_login(ip: str) -> None:
    now = time.monotonic()
    cutoff = now - config.LOGIN_RATE_LIMIT_WINDOW_SEC
    with _rate_limit_lock:
        recent = _prune_window(_failed_login_attempts.get(ip, []), cutoff)
        recent.append(now)
        _failed_login_attempts[ip] = recent

        if len(_failed_login_attempts) > _MAX_TRACKED_IPS:
            stale_ips = [
                key
                for key, items in _failed_login_attempts.items()
                if not _prune_window(items, cutoff)
            ]
            for key in stale_ips:
                _failed_login_attempts.pop(key, None)


def _clear_failed_logins(ip: str) -> None:
    with _rate_limit_lock:
        _failed_login_attempts.pop(ip, None)


def reset_login_rate_limiter() -> None:
    with _rate_limit_lock:
        _failed_login_attempts.clear()


@router.get("/api/auth/me")
def auth_me(request: Request):
    return {"authenticated": is_admin(request)}


@router.post("/api/auth/login")
def auth_login(body: LoginRequest, request: Request, response: Response):
    ip = _client_ip(request)
    _check_login_rate_limit(ip)
    if not hmac.compare_digest(body.password, config.ADMIN_PASSWORD):
        _record_failed_login(ip)
        raise ForbiddenError("管理员密码错误")

    _clear_failed_logins(ip)
    token = make_session_token()
    response.set_cookie(
        key=config.COOKIE_NAME,
        value=token,
        max_age=config.SESSION_TTL,
        httponly=True,
        samesite="lax",
        secure=config.COOKIE_SECURE,
        path="/",
    )
    return {"authenticated": True}


@router.post("/api/auth/logout")
def auth_logout(response: Response):
    response.delete_cookie(
        key=config.COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=config.COOKIE_SECURE,
    )
    return {"authenticated": False}


__all__ = ["router", "reset_login_rate_limiter"]
