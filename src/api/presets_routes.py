from fastapi import APIRouter

from src.presets import list_characters, list_model_groups, list_presets

router = APIRouter()


@router.get("/api/presets")
def get_presets():
    return {
        "presets": list_presets(),
        "characters": list_characters(),
        "model_groups": list_model_groups(),
    }


__all__ = ["router"]
