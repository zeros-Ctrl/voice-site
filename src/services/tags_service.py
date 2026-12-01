import time

from src.audio_utils import safe_delete_audio
from src.config import AUDIO_DIR
from src.db import (
    delete_tag_record,
    fetch_categories,
    fetch_tag_by_id,
    fetch_tags,
    insert_tag,
    mark_tag_queued,
    serialize_tag,
    update_tag_record,
)
from src.errors import BadRequestError, NotFoundError
from src.synthesis import enqueue_tag, get_tag_queue_info
from tts_engine import VOICE_PRESETS


def list_tags(voice="", category="", q=""):
    rows = fetch_tags(voice=voice, category=category, q=q)
    categories = fetch_categories()
    return {
        "tags": [serialize_tag(r) for r in rows],
        "categories": categories,
    }


def get_tag(tag_id):
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    data = serialize_tag(row)
    live_elapsed, queue_pos = get_tag_queue_info(tag_id)
    data["live_elapsed_sec"] = live_elapsed
    data["queue_position"] = queue_pos
    return data


def create_tag(body):
    if body.voice_preset not in VOICE_PRESETS:
        raise BadRequestError("未知的语音角色预设")
    preset = VOICE_PRESETS[body.voice_preset]
    text = body.text.strip()
    if not text:
        raise BadRequestError("朗读正文不能为空")
    title = body.title.strip() or (text[:18] + ("…" if len(text) > 18 else ""))
    lang = body.text_lang or preset["default_text_lang"]
    if lang not in ("zh", "ja", "en", "auto", "all_zh", "all_ja"):
        lang = preset["default_text_lang"]
    category = body.category.strip() or "日常"
    now = time.time()

    row = insert_tag(title, text, body.voice_preset, lang, body.speed_factor, category, now)
    enqueue_tag(row["id"])
    return serialize_tag(row)


def update_tag(tag_id, body):
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")

    new_preset = body.voice_preset if body.voice_preset is not None else row["voice_preset"]
    if new_preset not in VOICE_PRESETS:
        raise BadRequestError("未知的语音角色预设")

    new_text = body.text.strip() if body.text is not None else row["text"]
    new_title = body.title.strip() if body.title is not None else row["title"]
    if not new_title:
        new_title = new_text[:18] + ("…" if len(new_text) > 18 else "")
    new_lang = body.text_lang if body.text_lang is not None else row["text_lang"]
    new_speed = body.speed_factor if body.speed_factor is not None else row["speed_factor"]
    new_cat = body.category.strip() if body.category is not None else row["category"]

    need_synth = (
        body.resynthesize
        or new_text != row["text"]
        or new_preset != row["voice_preset"]
        or new_lang != row["text_lang"]
        or abs(float(new_speed) - float(row["speed_factor"])) > 1e-4
    )
    new_status = "queued" if need_synth else row["status"]

    updated = update_tag_record(
        tag_id=tag_id,
        title=new_title,
        text=new_text,
        voice_preset=new_preset,
        text_lang=new_lang,
        speed_factor=new_speed,
        category=new_cat or "日常",
        status=new_status,
        error_msg="" if need_synth else row["error_msg"],
        updated_at=time.time(),
    )
    if need_synth:
        enqueue_tag(tag_id)
    return serialize_tag(updated)


def resynthesize_tag(tag_id):
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    updated = mark_tag_queued(tag_id, time.time())
    enqueue_tag(tag_id)
    return serialize_tag(updated)


def delete_tag(tag_id):
    row = fetch_tag_by_id(tag_id)
    if not row:
        raise NotFoundError("标签不存在")
    audio_file = row["audio_file"]
    delete_tag_record(tag_id)
    safe_delete_audio(AUDIO_DIR, audio_file)
    return {"deleted": True, "id": tag_id}


__all__ = [
    "list_tags",
    "get_tag",
    "create_tag",
    "update_tag",
    "resynthesize_tag",
    "delete_tag",
]
