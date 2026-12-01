from pathlib import Path
from typing import List, Optional, Protocol, Tuple, runtime_checkable


@runtime_checkable
class TTSEnginePort(Protocol):
    """Abstract contract for TTS inference engines."""

    def synthesize_to_file(
        self,
        text: str,
        preset_id: str,
        out_path: Path,
        text_lang: Optional[str] = None,
        speed_factor: float = 1.0,
    ) -> Tuple[float, float]:
        ...

    def warmup(self, preset_id: str) -> float:
        ...

    def unload_all(self) -> None:
        ...

    def get_loaded_groups(self) -> List[str]:
        ...


__all__ = ["TTSEnginePort"]
