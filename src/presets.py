"""Pure-Python voice preset registry (zero heavy ML dependencies).

This module is the single source of truth for voice presets, character groupings,
model groups, and semantic frontend accents. Adding a new character or preset
only requires updating VOICE_PRESETS here.
"""

from typing import Any, Dict, List, Optional, Tuple

DEFAULT_ACCENT = "sky"

VOICE_PRESETS: Dict[str, Dict[str, Any]] = {
    "dny_normal": {
        "id": "dny_normal",
        "name": "dny · 中文标准",
        "short_name": "dny 中文",
        "badge": "中文 · v2Pro",
        "character": "dny",
        "character_label": "dny · 中文",
        "model_group": "dny_v2pro",
        "model_group_label": "dny (中文 v2Pro)",
        "accent": "sky",
        "description": "新训练 v2Pro 中文女声（清晰日常对话风）",
        "version": "v2Pro",
        "gpt_path": "GPT_weights_v2Pro/dny-e15.ckpt",
        "sovits_path": "SoVITS_weights_v2Pro/dny_e8_s216.pth",
        "ref_audio_path": "ref_audio_dny/dny_0148_0022426240_0022584000.wav",
        "prompt_text": "不过连我的力量都想借过去用，未免也太危险了。",
        "prompt_lang": "zh",
        "default_text_lang": "zh",
    },
    "dny_gentle": {
        "id": "dny_gentle",
        "name": "dny · 中文温柔",
        "short_name": "dny 温柔",
        "badge": "中文 · v2Pro",
        "character": "dny",
        "character_label": "dny · 中文",
        "model_group": "dny_v2pro",
        "model_group_label": "dny (中文 v2Pro)",
        "accent": "sky",
        "description": "新训练 v2Pro 中文女声（轻柔舒缓语调）",
        "version": "v2Pro",
        "gpt_path": "GPT_weights_v2Pro/dny-e15.ckpt",
        "sovits_path": "SoVITS_weights_v2Pro/dny_e8_s216.pth",
        "ref_audio_path": "ref_audio_dny/dny_0001_0000117440_0000252480.wav",
        "prompt_text": "漂亮的礼物盒本身，也很有价值吧。",
        "prompt_lang": "zh",
        "default_text_lang": "zh",
    },
    "yukino_strong": {
        "id": "yukino_strong",
        "name": "雪乃 Yukino · 日文清晰",
        "short_name": "雪乃 日文",
        "badge": "日文 · v1",
        "character": "yukino",
        "character_label": "雪乃 · 日文",
        "model_group": "yukino_v1",
        "model_group_label": "雪乃 (日文 v1)",
        "accent": "violet",
        "description": "雪之下雪乃 v1 声线（Strong 清晰干练）",
        "version": "v1",
        "gpt_path": "GPT_weights/Yukino_Strong-e25.ckpt",
        "sovits_path": "SoVITS_weights/Yukino_Strong.pth",
        "ref_audio_path": "ref_audio/003.一緒に過ごす時間が居心地いいって思えて　嬉しかった.wav",
        "prompt_text": "一緒に過ごす時間が居心地いいって思えて　嬉しかった",
        "prompt_lang": "ja",
        "default_text_lang": "ja",
    },
    "yukino_weak": {
        "id": "yukino_weak",
        "name": "雪乃 Yukino · 日文轻柔",
        "short_name": "雪乃 轻柔",
        "badge": "日文 · v1",
        "character": "yukino",
        "character_label": "雪乃 · 日文",
        "model_group": "yukino_v1",
        "model_group_label": "雪乃 (日文 v1)",
        "accent": "violet",
        "description": "雪之下雪乃 v1 声线（Weak 柔和低语）",
        "version": "v1",
        "gpt_path": "GPT_weights/Yukino_Weak-e25.ckpt",
        "sovits_path": "SoVITS_weights/Yukino_Weak_01.pth",
        "ref_audio_path": "ref_audio/003.一緒に過ごす時間が居心地いいって思えて　嬉しかった.wav",
        "prompt_text": "一緒に過ごす時間が居心地いいって思えて　嬉しかった",
        "prompt_lang": "ja",
        "default_text_lang": "ja",
    },
}

# Initial demo records seeded when the SQLite database starts empty.
# Format: (title, text, voice_preset, text_lang, speed_factor, category, audio_file, audio_duration)
DEFAULT_SEED_TAGS: Tuple[Tuple[str, str, str, str, float, str, str, float], ...] = (
    (
        "初见问候 · dny 中文",
        "晚上好呀，这是刚刚在你的电脑上训练完成的全新语音模型。听起来声音还像我吗？",
        "dny_normal",
        "zh",
        1.0,
        "问候",
        "seed_dny_demo.wav",
        7.70,
    ),
    (
        "音声テスト · 雪乃 日文",
        "こんにちは、雪ノ下雪乃です。音声合成サービスのテストに成功しました。",
        "yukino_strong",
        "ja",
        1.0,
        "日文",
        "seed_yukino_demo.wav",
        7.26,
    ),
)

_PUBLIC_PRESET_FIELDS = (
    "id",
    "name",
    "short_name",
    "badge",
    "character",
    "character_label",
    "model_group",
    "model_group_label",
    "accent",
    "description",
    "default_text_lang",
    "version",
)


def get_default_preset_id() -> str:
    return next(iter(VOICE_PRESETS))


def get_preset(preset_id: str) -> Optional[Dict[str, Any]]:
    return VOICE_PRESETS.get(preset_id)


def list_presets() -> List[Dict[str, Any]]:
    return [
        {field: preset[field] for field in _PUBLIC_PRESET_FIELDS}
        for preset in VOICE_PRESETS.values()
    ]


def list_characters() -> List[Dict[str, str]]:
    seen: Dict[str, Dict[str, str]] = {}
    for preset in VOICE_PRESETS.values():
        char_id = preset["character"]
        if char_id not in seen:
            seen[char_id] = {
                "id": char_id,
                "label": preset["character_label"],
                "accent": preset.get("accent", DEFAULT_ACCENT),
            }
    return list(seen.values())


def list_model_groups() -> List[Dict[str, str]]:
    seen: Dict[str, Dict[str, str]] = {}
    for preset in VOICE_PRESETS.values():
        group_id = preset["model_group"]
        if group_id not in seen:
            seen[group_id] = {
                "id": group_id,
                "label": preset["model_group_label"],
                "default_preset_id": preset["id"],
            }
    return list(seen.values())


def get_preset_ids_by_character(character_id: str) -> List[str]:
    if not character_id:
        return []
    return [
        preset["id"]
        for preset in VOICE_PRESETS.values()
        if preset["character"] == character_id
    ]


def get_model_group_label(model_group_id: str) -> str:
    for preset in VOICE_PRESETS.values():
        if preset["model_group"] == model_group_id:
            return preset["model_group_label"]
    return model_group_id


__all__ = [
    "DEFAULT_ACCENT",
    "VOICE_PRESETS",
    "DEFAULT_SEED_TAGS",
    "get_default_preset_id",
    "get_preset",
    "list_presets",
    "list_characters",
    "list_model_groups",
    "get_preset_ids_by_character",
    "get_model_group_label",
]
