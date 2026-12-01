from fastapi import APIRouter

from tts_engine import VOICE_PRESETS

router = APIRouter()


@router.get("/api/presets")
def get_presets():
    return {
        "presets": [
            {
                "id": p["id"],
                "name": p["name"],
                "short_name": p["short_name"],
                "badge": p["badge"],
                "accent": p["accent"],
                "description": p["description"],
                "default_text_lang": p["default_text_lang"],
                "version": p["version"],
            }
            for p in VOICE_PRESETS.values()
        ]
    }


__all__ = ["router"]
