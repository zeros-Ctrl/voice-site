"""Single-thread synthesis queue scheduler programmed against TTSEnginePort."""

import queue
import shutil
import threading
import time
import traceback
from typing import Dict, List, Optional, Tuple

import src.config as config
from src.audio_utils import generate_audio_filename, safe_delete_audio
from src.container import get_tts_engine
from src.db import (
    fetch_queued_tag_ids,
    fetch_tag_by_id,
    mark_tag_failed,
    mark_tag_ready,
    mark_tag_synthesizing,
)
from src.ports.tts import TTSEnginePort

synth_queue: "queue.Queue[int]" = queue.Queue()
worker_state: Dict[str, object] = {
    "active_tag_id": None,
    "started_at": 0.0,
    "pending_ids": [],
}
worker_state_lock = threading.Lock()
stop_event = threading.Event()
_worker_thread: Optional[threading.Thread] = None


def enqueue_tag(tag_id: int) -> None:
    """Enqueue a tag for synthesis.

    Note: We intentionally do NOT skip when active_tag_id == tag_id. If a tag is
    edited while an older synth_version is actively running, re-enqueuing ensures
    the worker will pick up and synthesize the newer version once the active job ends.
    """
    with worker_state_lock:
        pending_ids: List[int] = worker_state["pending_ids"]  # type: ignore[assignment]
        if tag_id not in pending_ids:
            pending_ids.append(tag_id)
            synth_queue.put(tag_id)


def get_queue_snapshot() -> Dict[str, object]:
    with worker_state_lock:
        active_id = worker_state["active_tag_id"]
        started_at = float(worker_state["started_at"])  # type: ignore[arg-type]
        elapsed = round(time.time() - started_at, 1) if active_id else 0.0
        pending = list(worker_state["pending_ids"])  # type: ignore[arg-type]
    return {
        "active_tag_id": active_id,
        "active_elapsed_sec": elapsed,
        "pending_ids": pending,
    }


def get_tag_queue_info(tag_id: int) -> Tuple[float, int]:
    with worker_state_lock:
        if worker_state["active_tag_id"] == tag_id:
            started_at = float(worker_state["started_at"])  # type: ignore[arg-type]
            live_elapsed = round(time.time() - started_at, 1)
        else:
            live_elapsed = 0.0
        pending_ids: List[int] = worker_state["pending_ids"]  # type: ignore[assignment]
        queue_pos = pending_ids.index(tag_id) + 1 if tag_id in pending_ids else 0
    return live_elapsed, queue_pos


def _ensure_sufficient_disk_space() -> None:
    min_mb = max(0, int(config.MIN_FREE_DISK_MB))
    if min_mb <= 0:
        return
    check_dir = config.AUDIO_DIR if config.AUDIO_DIR.exists() else config.DATA_DIR
    free_bytes = shutil.disk_usage(str(check_dir)).free
    if free_bytes < min_mb * 1024 * 1024:
        free_mb = round(free_bytes / (1024 * 1024), 1)
        raise OSError(
            f"磁盘剩余空间不足（当前 {free_mb} MB，最低保留 {min_mb} MB），已中止合成以保护数据库"
        )


def _process_tag(tag_id: int, engine: Optional[TTSEnginePort] = None) -> None:
    row = fetch_tag_by_id(tag_id)
    if row is None:
        return

    synth_version = int(row["synth_version"])
    if not mark_tag_synthesizing(tag_id, synth_version, time.time()):
        # Already claimed, superseded by a newer synth_version, or deleted.
        return

    text = row["text"]
    preset_id = row["voice_preset"]
    text_lang = row["text_lang"]
    speed = row["speed_factor"]
    old_file = row["audio_file"]

    fname = generate_audio_filename(
        tag_id, preset_id, text_lang, speed, text, f"{synth_version}:{time.time()}"
    )
    out_path = config.AUDIO_DIR / fname
    active_engine = engine if engine is not None else get_tts_engine()

    try:
        _ensure_sufficient_disk_space()
        dur, elapsed = active_engine.synthesize_to_file(
            text=text,
            preset_id=preset_id,
            out_path=out_path,
            text_lang=text_lang,
            speed_factor=speed,
        )
    except Exception as exc:
        safe_delete_audio(config.AUDIO_DIR, fname)
        _record_worker_failure(tag_id, synth_version, exc)
        return

    try:
        committed = mark_tag_ready(
            tag_id=tag_id,
            synth_version=synth_version,
            audio_file=fname,
            audio_duration=dur,
            synth_seconds=elapsed,
            updated_at=time.time(),
        )
    except Exception as exc:
        safe_delete_audio(config.AUDIO_DIR, fname)
        _record_worker_failure(tag_id, synth_version, exc)
        return

    if committed:
        safe_delete_audio(config.AUDIO_DIR, old_file, skip_filename=fname)
    else:
        # Stale version or deleted tag: remove the obsolete audio without touching newer state.
        safe_delete_audio(config.AUDIO_DIR, fname)


def _record_worker_failure(tag_id: int, synth_version: int, exc: Exception) -> None:
    err_text = f"{type(exc).__name__}: {exc}"
    traceback.print_exc()
    try:
        mark_tag_failed(tag_id, synth_version, err_text[:400], time.time())
    except Exception:
        pass


def synthesis_worker(poll_timeout: float = 0.5) -> None:
    while not stop_event.is_set():
        try:
            tag_id = synth_queue.get(timeout=poll_timeout)
        except queue.Empty:
            continue

        with worker_state_lock:
            pending_ids: List[int] = worker_state["pending_ids"]  # type: ignore[assignment]
            if tag_id in pending_ids:
                pending_ids.remove(tag_id)
            worker_state["active_tag_id"] = tag_id
            worker_state["started_at"] = time.time()

        try:
            _process_tag(tag_id)
        except Exception:
            traceback.print_exc()
        finally:
            with worker_state_lock:
                worker_state["active_tag_id"] = None
                worker_state["started_at"] = 0.0
            synth_queue.task_done()


def start_worker() -> threading.Thread:
    global _worker_thread
    for tag_id in fetch_queued_tag_ids():
        enqueue_tag(tag_id)
    if _worker_thread is not None and _worker_thread.is_alive():
        return _worker_thread
    stop_event.clear()
    _worker_thread = threading.Thread(
        target=synthesis_worker, daemon=True, name="tts-worker"
    )
    _worker_thread.start()
    return _worker_thread


def stop_worker(join_timeout: Optional[float] = None) -> None:
    global _worker_thread
    stop_event.set()
    t = _worker_thread
    if t is not None and join_timeout is not None:
        t.join(timeout=join_timeout)
        if not t.is_alive():
            _worker_thread = None


def reset_worker_state() -> None:
    """Drain in-memory queue and reset tracking state (intended for tests)."""
    with worker_state_lock:
        worker_state["active_tag_id"] = None
        worker_state["started_at"] = 0.0
        worker_state["pending_ids"] = []
        while True:
            try:
                synth_queue.get_nowait()
                synth_queue.task_done()
            except queue.Empty:
                break


__all__ = [
    "synth_queue",
    "worker_state",
    "worker_state_lock",
    "stop_event",
    "enqueue_tag",
    "get_queue_snapshot",
    "get_tag_queue_info",
    "synthesis_worker",
    "start_worker",
    "stop_worker",
    "reset_worker_state",
]
