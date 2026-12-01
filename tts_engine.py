import gc
import os
import sys
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf
import torch

from src.config import SITE_ROOT
from src.presets import VOICE_PRESETS, get_preset

GSV_ROOT = SITE_ROOT / "GPT-SoVITS"

# Cap CPU threads (default 2) to prevent Orange Pi 5 peak power brownout on standard 5V USB-C supplies.
# Can be raised to 4-6 via TTS_CPU_THREADS env var if using a solid 5V/4A power adapter.
_CPU_THREADS = int(os.environ.get("TTS_CPU_THREADS", "2"))
for _k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[_k] = str(_CPU_THREADS)
torch.set_num_threads(_CPU_THREADS)
try:
    torch.set_num_interop_threads(1)
except RuntimeError:
    pass


class DualModelTTSEngine:
    """Thread-safe dual-model GPT-SoVITS CPU engine for Orange Pi 5 (15 GB RAM)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._pipelines: Dict[str, Any] = {}
        self._active_weights: Dict[str, Tuple[str, str]] = {}
        self._initialized_sys = False

    def _ensure_gsv_imports(self):
        if self._initialized_sys:
            return
        os.chdir(str(GSV_ROOT))
        for p in (str(GSV_ROOT), str(GSV_ROOT / "GPT_SoVITS")):
            if p not in sys.path:
                sys.path.insert(0, p)
        os.environ["NLTK_DATA"] = str(GSV_ROOT / "runtime" / "nltk_data")
        os.environ.setdefault("G2PW", "0")
        self._initialized_sys = True

    def get_loaded_groups(self) -> List[str]:
        return list(self._pipelines.keys())

    def unload_all(self) -> None:
        with self._lock:
            self._pipelines.clear()
            self._active_weights.clear()
            gc.collect()

    def _get_pipeline(self, preset: Dict[str, Any]):
        self._ensure_gsv_imports()
        from GPT_SoVITS.TTS_infer_pack.TTS import TTS, TTS_Config

        group = preset["model_group"]
        gpt_path = preset["gpt_path"]
        sovits_path = preset["sovits_path"]

        if group not in self._pipelines:
            cfg_dict = {
                "custom": {
                    "device": "cpu",
                    "is_half": False,
                    "version": preset["version"],
                    "t2s_weights_path": gpt_path,
                    "vits_weights_path": sovits_path,
                    "cnhuhbert_base_path": "GPT_SoVITS/pretrained_models/chinese-hubert-base",
                    "bert_base_path": "GPT_SoVITS/pretrained_models/chinese-roberta-wwm-ext-large",
                }
            }
            cfg = TTS_Config(cfg_dict)
            tts = TTS(cfg)
            self._pipelines[group] = tts
            self._active_weights[group] = (gpt_path, sovits_path)
            return tts

        tts = self._pipelines[group]
        cur_gpt, cur_sovits = self._active_weights.get(group, ("", ""))
        if cur_gpt != gpt_path:
            tts.init_t2s_weights(gpt_path)
        if cur_sovits != sovits_path:
            tts.init_vits_weights(sovits_path)
        self._active_weights[group] = (gpt_path, sovits_path)
        return tts

    def warmup(self, preset_id: str) -> float:
        preset = get_preset(preset_id)
        if preset is None:
            raise ValueError(f"Unknown preset: {preset_id}")
        with self._lock:
            t0 = time.time()
            self._get_pipeline(preset)
            return round(time.time() - t0, 2)

    def synthesize_to_file(
        self,
        text: str,
        preset_id: str,
        out_path: Path,
        text_lang: Optional[str] = None,
        speed_factor: float = 1.0,
    ) -> Tuple[float, float]:
        preset = get_preset(preset_id)
        if preset is None:
            raise ValueError(f"Unknown preset: {preset_id}")
        lang = text_lang or preset["default_text_lang"]
        speed = max(0.6, min(1.6, float(speed_factor)))

        with self._lock:
            t0 = time.time()
            os.chdir(str(GSV_ROOT))
            tts = self._get_pipeline(preset)
            inputs = {
                "text": text.strip(),
                "text_lang": lang,
                "ref_audio_path": str(GSV_ROOT / preset["ref_audio_path"]),
                "prompt_text": preset["prompt_text"],
                "prompt_lang": preset["prompt_lang"],
                "top_k": 15,
                "top_p": 1.0,
                "temperature": 1.0,
                "text_split_method": "cut5",
                "batch_size": 1,
                "speed_factor": speed,
                "seed": 42,
                "parallel_infer": False,
                "repetition_penalty": 1.35,
                "streaming_mode": False,
            }
            sr = 32000
            chunks = []
            for s_rate, audio_data in tts.run(inputs):
                sr = s_rate
                chunks.append(audio_data)
            if not chunks:
                raise RuntimeError("TTS returned empty audio")
            audio = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
            out_path.parent.mkdir(parents=True, exist_ok=True)
            tmp_out = out_path.with_suffix(".tmp.wav")
            sf.write(str(tmp_out), audio, sr)
            os.replace(str(tmp_out), str(out_path))
            elapsed = round(time.time() - t0, 2)
            duration = round(len(audio) / float(sr), 2)
            return duration, elapsed


__all__ = ["SITE_ROOT", "GSV_ROOT", "VOICE_PRESETS", "DualModelTTSEngine"]
