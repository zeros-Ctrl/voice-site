import hmac

from fastapi import APIRouter, Request, Response

from src.auth import is_admin, make_session_token
from src.config import ADMIN_PASSWORD, COOKIE_NAME, SESSION_TTL
from src.errors import ForbiddenError
from src.schemas import LoginRequest

router = APIRouter()


@router.get("/api/auth/me")
def auth_me(request: Request):
    return {"authenticated": is_admin(request)}


@router.post("/api/auth/login")
def auth_login(body: LoginRequest, response: Response):
    if not hmac.compare_digest(body.password, ADMIN_PASSWORD):
        raise ForbiddenError("管理员密码错误")
    token = make_session_token()
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL,
        httponly=True,
        samesite="lax",
        path="/",
    )
    return {"authenticated": True}


@router.post("/api/auth/logout")
def auth_logout(response: Response):
    response.delete_cookie(key=COOKIE_NAME, path="/")
    return {"authenticated": False}


__all__ = ["router"]
