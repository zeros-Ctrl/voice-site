import queue
import threading
import time
import traceback

from src.audio_utils import generate_audio_filename, safe_delete_audio
from src.config import AUDIO_DIR
from src.db import (
    fetch_queued_tag_ids,
    fetch_tag_by_id,
    mark_tag_failed,
    mark_tag_ready,
    mark_tag_synthesizing,
    tag_exists,
)
from tts_engine import DualModelTTSEngine

engine = DualModelTTSEngine()
synth_queue: "queue.Queue[int]" = queue.Queue()
worker_state = {
    "active_tag_id": None,
    "started_at": 0.0,
    "pending_ids": [],
}
worker_state_lock = threading.Lock()
stop_event = threading.Event()


def enqueue_tag(tag_id: int):
    with worker_state_lock:
        if tag_id not in worker_state["pending_ids"] and worker_state["active_tag_id"] != tag_id:
            worker_state["pending_ids"].append(tag_id)
            synth_queue.put(tag_id)


def get_queue_snapshot():
    with worker_state_lock:
        active_id = worker_state["active_tag_id"]
        elapsed = round(time.time() - worker_state["started_at"], 1) if active_id else 0.0
        pending = list(worker_state["pending_ids"])
    return {
        "active_tag_id": active_id,
        "active_elapsed_sec": elapsed,
        "pending_ids": pending,
    }


def get_tag_queue_info(tag_id):
    with worker_state_lock:
        if worker_state["active_tag_id"] == tag_id:
            live_elapsed = round(time.time() - worker_state["started_at"], 1)
        else:
            live_elapsed = 0.0
        queue_pos = (
            worker_state["pending_ids"].index(tag_id) + 1
            if tag_id in worker_state["pending_ids"]
            else 0
        )
    return live_elapsed, queue_pos


def _process_tag(tag_id):
    row = fetch_tag_by_id(tag_id)
    if row is None:
        return
    mark_tag_synthesizing(tag_id, time.time())

    text = row["text"]
    preset_id = row["voice_preset"]
    text_lang = row["text_lang"]
    speed = row["speed_factor"]
    old_file = row["audio_file"]

    fname = generate_audio_filename(tag_id, preset_id, text_lang, speed, text, time.time())
    out_path = AUDIO_DIR / fname

    dur, elapsed = engine.synthesize_to_file(
        text=text,
        preset_id=preset_id,
        out_path=out_path,
        text_lang=text_lang,
        speed_factor=speed,
    )

    if tag_exists(tag_id):
        mark_tag_ready(tag_id, fname, dur, elapsed, time.time())
        safe_delete_audio(AUDIO_DIR, old_file, skip_filename=fname)
    else:
        safe_delete_audio(AUDIO_DIR, fname)


def _record_worker_failure(tag_id, exc):
    err_text = f"{type(exc).__name__}: {exc}"
    traceback.print_exc()
    try:
        mark_tag_failed(tag_id, err_text[:400], time.time())
    except Exception:
        pass


def synthesis_worker():
    while not stop_event.is_set():
        try:
            tag_id = synth_queue.get(timeout=1.0)
        except queue.Empty:
            continue

        with worker_state_lock:
            if tag_id in worker_state["pending_ids"]:
                worker_state["pending_ids"].remove(tag_id)
            worker_state["active_tag_id"] = tag_id
            worker_state["started_at"] = time.time()

        try:
            _process_tag(tag_id)
        except Exception as e:
            _record_worker_failure(tag_id, e)
        finally:
            with worker_state_lock:
                worker_state["active_tag_id"] = None
                worker_state["started_at"] = 0.0
            synth_queue.task_done()


def start_worker():
    for tag_id in fetch_queued_tag_ids():
        enqueue_tag(tag_id)
    t = threading.Thread(target=synthesis_worker, daemon=True, name="tts-worker")
    t.start()
    return t


def stop_worker():
    stop_event.set()


__all__ = [
    "engine",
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
]
