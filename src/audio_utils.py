import hashlib
from pathlib import Path

from src.errors import BadRequestError, NotFoundError


def validate_audio_filename(filename):
    if "/" in filename or "\\" in filename or ".." in filename:
        raise BadRequestError("非法文件名")


def resolve_audio_path(audio_dir, filename):
    validate_audio_filename(filename)
    path = Path(audio_dir) / filename
    if not path.is_file():
        raise NotFoundError("音频文件不存在")
    return path


def generate_audio_filename(tag_id, preset_id, text_lang, speed, text, timestamp):
    h = hashlib.md5(f"{tag_id}|{preset_id}|{text_lang}|{speed}|{text}|{timestamp}".encode("utf-8")).hexdigest()[:10]
    return f"tag_{tag_id}_{h}.wav"


def safe_delete_audio(audio_dir, filename, skip_filename=None):
    if not filename or filename == skip_filename or filename.startswith("seed_"):
        return
    try:
        (Path(audio_dir) / filename).unlink(missing_ok=True)
    except OSError:
        pass


__all__ = [
    "validate_audio_filename",
    "resolve_audio_path",
    "generate_audio_filename",
    "safe_delete_audio",
]
