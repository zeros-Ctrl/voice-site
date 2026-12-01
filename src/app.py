from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from src.api.audio_routes import router as audio_router
from src.api.auth_routes import router as auth_router
from src.api.model_routes import router as model_router
from src.api.presets_routes import router as presets_router
from src.api.status_routes import router as status_router
from src.api.tags_routes import router as tags_router
from src.config import CORS_ORIGINS, CORS_ORIGIN_REGEX, STATIC_DIR
from src.db import init_db
from src.errors import AppError, NotFoundError
from src.synthesis import start_worker, stop_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    start_worker()
    yield
    stop_worker()


app = FastAPI(title="Voice Chimes · Orange Pi 5 音声标签墙", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

app.include_router(auth_router)
app.include_router(presets_router)
app.include_router(status_router)
app.include_router(model_router)
app.include_router(tags_router)
app.include_router(audio_router)


@app.get("/{full_path:path}", response_class=HTMLResponse)
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise NotFoundError("API endpoint not found")
    index_path = STATIC_DIR / "index.html"
    return FileResponse(str(index_path), media_type="text/html; charset=utf-8")


__all__ = ["app", "lifespan", "app_error_handler", "spa_fallback"]
