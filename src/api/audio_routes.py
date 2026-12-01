from fastapi import APIRouter
from fastapi.responses import FileResponse

from src.audio_utils import resolve_audio_path
from src.config import AUDIO_DIR

router = APIRouter()


@router.get("/api/audio/{filename}")
def get_audio(filename: str):
    path = resolve_audio_path(AUDIO_DIR, filename)
    return FileResponse(str(path), media_type="audio/wav", filename=filename)


__all__ = ["router"]
