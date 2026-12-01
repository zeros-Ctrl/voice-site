"""Application wiring container for injectable infrastructure ports."""

import threading
from pathlib import Path
from typing import Callable, List, Optional, Tuple

from src.ports.tts import TTSEnginePort


class LazyDualModelTTSEngine:
    """Lazy TTSEnginePort adapter that defers importing tts_engine (and torch)
    until the first actual warmup() or synthesize_to_file() call."""

    def __init__(self, factory: Optional[Callable[[], TTSEnginePort]] = None):
        self._factory = factory
        self._lock = threading.Lock()
        self._engine: Optional[TTSEnginePort] = None

    def _get_real_engine(self) -> TTSEnginePort:
        if self._engine is not None:
            return self._engine
        with self._lock:
            if self._engine is None:
                if self._factory is not None:
                    self._engine = self._factory()
                else:
                    from tts_engine import DualModelTTSEngine

                    self._engine = DualModelTTSEngine()
            return self._engine

    def get_loaded_groups(self) -> List[str]:
        if self._engine is None:
            return []
        return self._engine.get_loaded_groups()

    def unload_all(self) -> None:
        with self._lock:
            if self._engine is None:
                return
            self._engine.unload_all()

    def warmup(self, preset_id: str) -> float:
        return self._get_real_engine().warmup(preset_id)

    def synthesize_to_file(
        self,
        text: str,
        preset_id: str,
        out_path: Path,
        text_lang: Optional[str] = None,
        speed_factor: float = 1.0,
    ) -> Tuple[float, float]:
        return self._get_real_engine().synthesize_to_file(
            text=text,
            preset_id=preset_id,
            out_path=out_path,
            text_lang=text_lang,
            speed_factor=speed_factor,
        )


_container_lock = threading.Lock()
_tts_engine: TTSEnginePort = LazyDualModelTTSEngine()


def get_tts_engine() -> TTSEnginePort:
    return _tts_engine


def set_tts_engine(engine: TTSEnginePort) -> None:
    global _tts_engine
    with _container_lock:
        _tts_engine = engine


def reset_tts_engine() -> TTSEnginePort:
    global _tts_engine
    with _container_lock:
        _tts_engine = LazyDualModelTTSEngine()
        return _tts_engine


__all__ = [
    "LazyDualModelTTSEngine",
    "get_tts_engine",
    "set_tts_engine",
    "reset_tts_engine",
]
