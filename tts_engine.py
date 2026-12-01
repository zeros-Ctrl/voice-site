import gc
import os
import sys
import threading
import time
from pathlib import Path
from typing import Dict, Any, Optional, Tuple

import numpy as np
import soundfile as sf
import torch

SITE_ROOT = Path("/home/orangepi/voice-site")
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

VOICE_PRESETS: Dict[str, Dict[str, Any]] = {
    "dny_normal": {
        "id": "dny_normal",
        "name": "dny · 中文标准",
        "short_name": "dny 中文",
        "badge": "中文 · v2Pro",
        "accent": "dny",
        "description": "新训练 v2Pro 中文女声（清晰日常对话风）",
        "model_group": "dny_v2pro",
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
        "accent": "dny",
        "description": "新训练 v2Pro 中文女声（轻柔舒缓语调）",
        "model_group": "dny_v2pro",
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
        "accent": "yukino",
        "description": "雪之下雪乃 v1 声线（Strong 清晰干练）",
        "model_group": "yukino_v1",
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
        "accent": "yukino",
        "description": "雪之下雪乃 v1 声线（Weak 柔和低语）",
        "model_group": "yukino_v1",
        "version": "v1",
        "gpt_path": "GPT_weights/Yukino_Weak-e25.ckpt",
        "sovits_path": "SoVITS_weights/Yukino_Weak_01.pth",
        "ref_audio_path": "ref_audio/003.一緒に過ごす時間が居心地いいって思えて　嬉しかった.wav",
        "prompt_text": "一緒に過ごす時間が居心地いいって思えて　嬉しかった",
        "prompt_lang": "ja",
        "default_text_lang": "ja",
    },
}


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

    def get_loaded_groups(self):
        return list(self._pipelines.keys())

    def unload_all(self):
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
        if preset_id not in VOICE_PRESETS:
            raise ValueError(f"Unknown preset: {preset_id}")
        with self._lock:
            t0 = time.time()
            self._get_pipeline(VOICE_PRESETS[preset_id])
            return round(time.time() - t0, 2)

    def synthesize_to_file(
        self,
        text: str,
        preset_id: str,
        out_path: Path,
        text_lang: Optional[str] = None,
        speed_factor: float = 1.0,
    ) -> Tuple[float, float]:
        if preset_id not in VOICE_PRESETS:
            raise ValueError(f"Unknown preset: {preset_id}")
        preset = VOICE_PRESETS[preset_id]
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
