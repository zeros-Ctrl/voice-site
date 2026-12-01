from typing import Optional

from pydantic import BaseModel, Field

from src.presets import get_default_preset_id


class LoginRequest(BaseModel):
    password: str


class TagCreateRequest(BaseModel):
    title: str = Field(default="", max_length=80)
    text: str = Field(..., min_length=1, max_length=600)
    voice_preset: str = Field(default_factory=get_default_preset_id)
    text_lang: Optional[str] = Field(default=None)
    speed_factor: float = Field(default=1.0, ge=0.7, le=1.4)
    category: str = Field(default="日常", max_length=24)


class TagUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=80)
    text: Optional[str] = Field(default=None, min_length=1, max_length=600)
    voice_preset: Optional[str] = Field(default=None)
    text_lang: Optional[str] = Field(default=None)
    speed_factor: Optional[float] = Field(default=None, ge=0.7, le=1.4)
    category: Optional[str] = Field(default=None, max_length=24)
    resynthesize: bool = Field(default=False)


class WarmupRequest(BaseModel):
    preset_id: str = Field(default_factory=get_default_preset_id)


__all__ = [
    "LoginRequest",
    "TagCreateRequest",
    "TagUpdateRequest",
    "WarmupRequest",
]
