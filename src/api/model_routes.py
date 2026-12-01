from fastapi import APIRouter, Depends

from src.auth import require_admin
from src.errors import BadRequestError
from src.schemas import WarmupRequest
from src.synthesis import engine
from tts_engine import VOICE_PRESETS

router = APIRouter()


@router.post("/api/admin/warmup", dependencies=[Depends(require_admin)])
def admin_warmup(body: WarmupRequest):
    if body.preset_id not in VOICE_PRESETS:
        raise BadRequestError("无效的角色预设")
    sec = engine.warmup(body.preset_id)
    return {
        "status": "ok",
        "preset_id": body.preset_id,
        "load_seconds": sec,
        "loaded_models": engine.get_loaded_groups(),
    }


@router.post("/api/admin/unload", dependencies=[Depends(require_admin)])
def admin_unload():
    engine.unload_all()
    return {"status": "ok", "loaded_models": engine.get_loaded_groups()}


__all__ = ["router"]
