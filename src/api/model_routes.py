from fastapi import APIRouter, Depends

from src.auth import require_admin
from src.container import get_tts_engine
from src.errors import BadRequestError
from src.ports.tts import TTSEnginePort
from src.presets import get_preset
from src.schemas import WarmupRequest

router = APIRouter()


@router.post("/api/admin/warmup", dependencies=[Depends(require_admin)])
def admin_warmup(
    body: WarmupRequest,
    engine: TTSEnginePort = Depends(get_tts_engine),
):
    if get_preset(body.preset_id) is None:
        raise BadRequestError("无效的角色预设")
    sec = engine.warmup(body.preset_id)
    return {
        "status": "ok",
        "preset_id": body.preset_id,
        "load_seconds": sec,
        "loaded_models": engine.get_loaded_groups(),
    }


@router.post("/api/admin/unload", dependencies=[Depends(require_admin)])
def admin_unload(engine: TTSEnginePort = Depends(get_tts_engine)):
    engine.unload_all()
    return {"status": "ok", "loaded_models": engine.get_loaded_groups()}


__all__ = ["router"]
