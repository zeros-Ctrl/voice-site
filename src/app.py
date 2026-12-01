from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import src.config as config
from src.api.audio_routes import router as audio_router
from src.api.auth_routes import router as auth_router
from src.api.model_routes import router as model_router
from src.api.presets_routes import router as presets_router
from src.api.status_routes import router as status_router
from src.api.tags_routes import router as tags_router
from src.db import init_db
from src.errors import AppError, NotFoundError
from src.presets import DEFAULT_SEED_TAGS
from src.synthesis import start_worker, stop_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    config.validate_security_config()
    init_db(seed_items=DEFAULT_SEED_TAGS)
    start_worker()
    yield
    stop_worker(join_timeout=2.0)


async def app_error_handler(request: Request, exc: AppError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


def create_app(serve_legacy_spa: Optional[bool] = None) -> FastAPI:
    enable_legacy_spa = (
        config.SERVE_LEGACY_SPA if serve_legacy_spa is None else serve_legacy_spa
    )

    application = FastAPI(
        title="Voice Chimes · Orange Pi 5 音声标签墙",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ORIGINS,
        allow_origin_regex=config.CORS_ORIGIN_REGEX or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.add_exception_handler(AppError, app_error_handler)

    application.include_router(auth_router)
    application.include_router(presets_router)
    application.include_router(status_router)
    application.include_router(model_router)
    application.include_router(tags_router)
    application.include_router(audio_router)

    if enable_legacy_spa:
        if config.STATIC_DIR.is_dir():
            application.mount(
                "/static",
                StaticFiles(directory=str(config.STATIC_DIR)),
                name="static",
            )

        @application.get("/{full_path:path}", response_class=HTMLResponse)
        def spa_fallback(full_path: str):
            if full_path.startswith("api/"):
                raise NotFoundError("API endpoint not found")
            index_path = config.STATIC_DIR / "index.html"
            if not index_path.is_file():
                raise NotFoundError("Legacy SPA index not found")
            return FileResponse(str(index_path), media_type="text/html; charset=utf-8")

    return application


app = create_app()


__all__ = ["app", "create_app", "lifespan", "app_error_handler"]
