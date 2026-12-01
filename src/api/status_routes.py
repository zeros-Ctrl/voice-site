import shutil

import psutil
from fastapi import APIRouter, Request

from src.auth import is_admin
from src.db import fetch_tag_counts
from src.synthesis import engine, get_queue_snapshot

router = APIRouter()


@router.get("/api/status")
def get_status(request: Request):
    vm = psutil.virtual_memory()
    disk = shutil.disk_usage("/")
    queue_snapshot = get_queue_snapshot()
    total_tags, ready_tags = fetch_tag_counts()
    return {
        "authenticated": is_admin(request),
        "device": "Orange Pi 5 (RK3588 CPU)",
        "cpu_percent": psutil.cpu_percent(interval=None),
        "ram_used_gb": round(vm.used / 1024**3, 2),
        "ram_total_gb": round(vm.total / 1024**3, 2),
        "ram_percent": vm.percent,
        "disk_free_gb": round(disk.free / 1024**3, 2),
        "disk_total_gb": round(disk.total / 1024**3, 2),
        "loaded_models": engine.get_loaded_groups(),
        "queue": queue_snapshot,
        "tags_total": total_tags,
        "tags_ready": ready_tags,
    }


__all__ = ["router"]
