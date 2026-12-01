from fastapi import APIRouter
from fastapi.responses import FileResponse

import src.config as config
from src.audio_utils import resolve_audio_path

router = APIRouter()


@router.get("/api/audio/{filename}")
def get_audio(filename: str):
    path = resolve_audio_path(config.AUDIO_DIR, filename)
    return FileResponse(str(path), media_type="audio/wav", filename=filename)


__all__ = ["router"]
