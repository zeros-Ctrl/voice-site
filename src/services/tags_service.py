"""Business service layer between HTTP routes, presets, DB, and synthesis scheduler."""

import sqlite3
import time
from typing import Any, Dict, List, Optional

import src.config as config
from src.audio_utils import safe_delete_audio
from src.db import (
    delete_tag_record,
    fetch_categories,
    fetch_tag_by_id,
    fetch_tags,
    insert_tag,
    mark_tag_queued,
    update_tag_record,
)
from src.errors import BadRequestError, NotFoundError
from src.presets import DEFAULT_ACCENT, get_preset, get_preset_ids_by_character
from src.synthesis import enqueue_tag, get_tag_queue_info

_ALLOWED_LANGS = ("zh", "ja", "en", "auto", "all_zh", "all_ja")


def serialize_tag(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    preset = get_preset(d["voice_preset"]) or {}
    d["preset_name"] = preset.get("name", d["voice_preset"])
    d["preset_short"] = preset.get("short_name", d["voice_preset"])
    d["preset_badge"] = preset.get("badge", "")
    d["character"] = preset.get("character", "")
    d["character_label"] = preset.get("character_label", "")
    d["model_group"] = preset.get("model_group", "")
    d["accent"] = preset.get("accent", DEFAULT_ACCENT)
    d["audio_url"] = (
        f"/api/audio/{d['audio_file']}"
        if d.get("audio_file") and d["status"] == "ready"
        else ""
    )
    return d


def _resolve_voice_filter(voice: str) -> Optional[List[str]]:
    cleaned = voice.strip()
    if not cleaned:
        return None

    char_preset_ids = get_preset_ids_by_character(cleaned)
    if char_preset_ids:
        return char_preset_ids

    if get_preset(cleaned) is not None:
        return [cleaned]

    # Non-empty unknown character/preset filter returns an empty result set.
    return []


def list_tags(voice: str = "", category: str = "", q: str = "") -> Dict[str, Any]:
    preset_ids = _resolve_voice_filter(voice)
    rows = fetch_tags(preset_ids=preset_ids, category=category, q=q)
    categories = fetch_categories()
    return {
        "tags": [serialize_tag(r) for r in rows],
        "categories": categories,
    }


def get_tag(tag_id: int) -> Dict[str, Any]:
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    data = serialize_tag(row)
    live_elapsed, queue_pos = get_tag_queue_info(tag_id)
    data["live_elapsed_sec"] = live_elapsed
    data["queue_position"] = queue_pos
    return data


def create_tag(body) -> Dict[str, Any]:
    preset = get_preset(body.voice_preset)
    if preset is None:
        raise BadRequestError("未知的语音角色预设")

    text = body.text.strip()
    if not text:
        raise BadRequestError("朗读正文不能为空")

    title = body.title.strip() or (text[:18] + ("…" if len(text) > 18 else ""))
    lang = body.text_lang or preset["default_text_lang"]
    if lang not in _ALLOWED_LANGS:
        lang = preset["default_text_lang"]
    category = body.category.strip() or "日常"
    now = time.time()

    row = insert_tag(
        title, text, body.voice_preset, lang, body.speed_factor, category, now
    )
    enqueue_tag(row["id"])
    return serialize_tag(row)


def update_tag(tag_id: int, body) -> Dict[str, Any]:
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")

    new_preset = (
        body.voice_preset if body.voice_preset is not None else row["voice_preset"]
    )
    preset = get_preset(new_preset)
    if preset is None:
        raise BadRequestError("未知的语音角色预设")

    new_text = body.text.strip() if body.text is not None else row["text"]
    if not new_text:
        raise BadRequestError("朗读正文不能为空")

    new_title = body.title.strip() if body.title is not None else row["title"]
    if not new_title:
        new_title = new_text[:18] + ("…" if len(new_text) > 18 else "")

    new_lang = body.text_lang if body.text_lang is not None else row["text_lang"]
    if new_lang not in _ALLOWED_LANGS:
        new_lang = preset["default_text_lang"]

    new_speed = (
        body.speed_factor if body.speed_factor is not None else row["speed_factor"]
    )
    new_cat = body.category.strip() if body.category is not None else row["category"]

    need_synth = (
        body.resynthesize
        or new_text != row["text"]
        or new_preset != row["voice_preset"]
        or new_lang != row["text_lang"]
        or abs(float(new_speed) - float(row["speed_factor"])) > 1e-4
    )

    updated = update_tag_record(
        tag_id=tag_id,
        title=new_title,
        text=new_text,
        voice_preset=new_preset,
        text_lang=new_lang,
        speed_factor=new_speed,
        category=new_cat or "日常",
        bump_version=need_synth,
        updated_at=time.time(),
    )
    if updated is None:
        raise NotFoundError("标签不存在")

    if need_synth:
        enqueue_tag(tag_id)
    return serialize_tag(updated)


def resynthesize_tag(tag_id: int) -> Dict[str, Any]:
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    updated = mark_tag_queued(tag_id, time.time())
    if updated is None:
        raise NotFoundError("标签不存在")
    enqueue_tag(tag_id)
    return serialize_tag(updated)


def delete_tag(tag_id: int) -> Dict[str, Any]:
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    audio_file = row["audio_file"]
    delete_tag_record(tag_id)
    safe_delete_audio(config.AUDIO_DIR, audio_file)
    return {"deleted": True, "id": tag_id}


__all__ = [
    "serialize_tag",
    "list_tags",
    "get_tag",
    "create_tag",
    "update_tag",
    "resynthesize_tag",
    "delete_tag",
]
