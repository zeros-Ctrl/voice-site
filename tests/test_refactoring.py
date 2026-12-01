"""Automated verification suite for voice-site architectural refactoring.

Covers:
1. Importing src.db / src.presets / src.app never loads torch or tts_engine.
2. Idempotent SQLite schema migration on legacy DBs lacking synth_version.
3. Dynamic character/preset filtering (including dynamically added characters) & unknown voice handling.
4. P0-1 synth_version race condition: editing A -> B during active synthesis publishes B and cleans stale A.
5. P0-1 stale failure immunity: old job A failing after edit to B cannot overwrite B's state.
6. TTSEnginePort injection via container & API routes (/api/presets, /api/status, /api/admin/warmup|unload).
7. Production password enforcement & VOICE_SERVE_LEGACY_SPA toggle.
"""

import os
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from typing import Dict, List, Optional, Tuple

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient

import src.config as config
import src.container as container
import src.db as db
import src.presets as presets
import src.synthesis as synthesis
from src.app import create_app
from src.ports.tts import TTSEnginePort
from src.schemas import TagCreateRequest, TagUpdateRequest
from src.services import tags_service


class MockTTSEngine:
    """Thread-safe mock engine implementing TTSEnginePort for deterministic race testing."""

    def __init__(
        self,
        block_on_text: Optional[str] = None,
        fail_on_text: Optional[str] = None,
    ):
        self.block_on_text = block_on_text
        self.fail_on_text = fail_on_text
        self.started_event = threading.Event()
        self.release_event = threading.Event()
        self.calls: List[Tuple[str, str, str]] = []
        self.loaded_groups: List[str] = []

    def get_loaded_groups(self) -> List[str]:
        return list(self.loaded_groups)

    def unload_all(self) -> None:
        self.loaded_groups.clear()

    def warmup(self, preset_id: str) -> float:
        preset = presets.get_preset(preset_id)
        if preset is None:
            raise ValueError(f"Unknown preset: {preset_id}")
        group = preset["model_group"]
        if group not in self.loaded_groups:
            self.loaded_groups.append(group)
        return 0.12

    def synthesize_to_file(
        self,
        text: str,
        preset_id: str,
        out_path: Path,
        text_lang: Optional[str] = None,
        speed_factor: float = 1.0,
    ) -> Tuple[float, float]:
        self.calls.append((text, preset_id, out_path.name))
        if self.block_on_text is not None and text == self.block_on_text:
            self.started_event.set()
            assert self.release_event.wait(timeout=5.0), "Timed out waiting to release blocked synthesis"

        if self.fail_on_text is not None and text == self.fail_on_text:
            raise RuntimeError(f"Simulated synthesis failure for {text}")

        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(f"MOCK_AUDIO:{text}:{preset_id}", encoding="utf-8")
        return 1.5, 0.05


class VoiceSiteRefactoringTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp_dir = tempfile.TemporaryDirectory()
        self.tmp_root = Path(self._tmp_dir.name)
        self._orig_data_dir = config.DATA_DIR
        self._orig_audio_dir = config.AUDIO_DIR
        self._orig_db_path = config.DB_PATH

        config.DATA_DIR = self.tmp_root / "data"
        config.AUDIO_DIR = config.DATA_DIR / "audio"
        config.DB_PATH = config.DATA_DIR / "voice_tags.db"
        config.DATA_DIR.mkdir(parents=True, exist_ok=True)
        config.AUDIO_DIR.mkdir(parents=True, exist_ok=True)

        synthesis.stop_worker(join_timeout=2.0)
        synthesis.reset_worker_state()
        container.reset_tts_engine()

    def tearDown(self) -> None:
        synthesis.stop_worker(join_timeout=2.0)
        synthesis.reset_worker_state()
        container.reset_tts_engine()

        config.DATA_DIR = self._orig_data_dir
        config.AUDIO_DIR = self._orig_audio_dir
        config.DB_PATH = self._orig_db_path
        self._tmp_dir.cleanup()

    def _wait_until(self, predicate, timeout: float = 5.0) -> None:
        deadline = time.time() + timeout
        while time.time() < deadline:
            if predicate():
                return
            time.sleep(0.02)
        self.fail("Condition not satisfied before timeout")

    def test_db_and_app_imports_do_not_load_torch(self) -> None:
        """Importing src.db, src.presets, src.synthesis, and src.app must never import torch."""
        code = (
            "import sys\n"
            "import src.db\n"
            "import src.presets\n"
            "import src.ports.tts\n"
            "import src.container\n"
            "import src.synthesis\n"
            "import src.services.tags_service\n"
            "import src.app\n"
            "assert 'torch' not in sys.modules, 'torch should not be imported'\n"
            "assert 'tts_engine' not in sys.modules, 'tts_engine should not be imported'\n"
            "assert src.container.get_tts_engine().get_loaded_groups() == []\n"
            "assert 'torch' not in sys.modules, 'get_loaded_groups should not import torch'\n"
            "print('OK_NO_TORCH')\n"
        )
        env = os.environ.copy()
        env["VOICE_SITE_ROOT"] = str(self.tmp_root)
        proc = subprocess.run(
            [sys.executable, "-c", code],
            cwd=str(PROJECT_ROOT),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, msg=f"stderr:\n{proc.stderr}\nstdout:\n{proc.stdout}")
        self.assertIn("OK_NO_TORCH", proc.stdout)

    def test_legacy_sqlite_migration_is_idempotent(self) -> None:
        """Legacy DB missing synth_version upgrades cleanly and stays idempotent across reruns."""
        conn = sqlite3.connect(str(config.DB_PATH))
        conn.execute(
            """
            CREATE TABLE tags (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                text TEXT NOT NULL,
                voice_preset TEXT NOT NULL,
                text_lang TEXT NOT NULL,
                speed_factor REAL NOT NULL DEFAULT 1.0,
                category TEXT NOT NULL DEFAULT '日常',
                status TEXT NOT NULL DEFAULT 'queued',
                error_msg TEXT DEFAULT '',
                audio_file TEXT DEFAULT '',
                audio_duration REAL DEFAULT 0.0,
                synth_seconds REAL DEFAULT 0.0,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )
        now = time.time()
        conn.execute(
            """
            INSERT INTO tags (
                title, text, voice_preset, text_lang, speed_factor, category,
                status, error_msg, audio_file, audio_duration, synth_seconds,
                created_at, updated_at
            ) VALUES ('旧标签', '旧正文', 'dny_normal', 'zh', 1.0, '日常',
                      'synthesizing', '', '', 0.0, 0.0, ?, ?)
            """,
            (now, now),
        )
        conn.commit()
        conn.close()

        # Run twice to confirm idempotency.
        db.init_db()
        db.init_db()

        with db.db_connection() as check_conn:
            cols = {r["name"] for r in check_conn.execute("PRAGMA table_info(tags)").fetchall()}
            self.assertIn("synth_version", cols)
            row = check_conn.execute("SELECT * FROM tags WHERE title='旧标签'").fetchone()
            self.assertIsNotNone(row)
            self.assertEqual(row["synth_version"], 1)
            # Interrupted synthesizing status should also recover to queued.
            self.assertEqual(row["status"], "queued")

    def test_dynamic_character_and_preset_filtering(self) -> None:
        """Filtering resolves characters dynamically from src.presets without hardcoded db branches."""
        db.init_db()
        now = time.time()
        db.insert_tag("T1", "你好", "dny_normal", "zh", 1.0, "日常", now)
        db.insert_tag("T2", "温柔你好", "dny_gentle", "zh", 1.0, "日常", now + 1)
        db.insert_tag("T3", "こんにちは", "yukino_strong", "ja", 1.0, "日文", now + 2)

        dny_res = tags_service.list_tags(voice="dny")
        self.assertEqual({t["voice_preset"] for t in dny_res["tags"]}, {"dny_normal", "dny_gentle"})
        self.assertTrue(all(t["accent"] == "sky" for t in dny_res["tags"]))

        yukino_res = tags_service.list_tags(voice="yukino")
        self.assertEqual([t["voice_preset"] for t in yukino_res["tags"]], ["yukino_strong"])
        self.assertEqual(yukino_res["tags"][0]["accent"], "violet")

        preset_res = tags_service.list_tags(voice="dny_gentle")
        self.assertEqual([t["voice_preset"] for t in preset_res["tags"]], ["dny_gentle"])

        unknown_res = tags_service.list_tags(voice="nonexistent_character")
        self.assertEqual(unknown_res["tags"], [])

        # Dynamically register a brand-new character in presets only -> filtering works immediately.
        temp_preset_id = "kaguya_bright"
        presets.VOICE_PRESETS[temp_preset_id] = {
            "id": temp_preset_id,
            "name": "辉夜 · 日文清亮",
            "short_name": "辉夜 日文",
            "badge": "日文 · v2",
            "character": "kaguya",
            "character_label": "辉夜 · 日文",
            "model_group": "kaguya_v2",
            "model_group_label": "辉夜 (日文 v2)",
            "accent": "emerald",
            "description": "测试动态新增角色",
            "version": "v2",
            "gpt_path": "mock.ckpt",
            "sovits_path": "mock.pth",
            "ref_audio_path": "mock.wav",
            "prompt_text": "test",
            "prompt_lang": "ja",
            "default_text_lang": "ja",
        }
        try:
            db.insert_tag("T4", "お可愛いこと", temp_preset_id, "ja", 1.0, "语录", now + 3)
            kaguya_res = tags_service.list_tags(voice="kaguya")
            self.assertEqual(len(kaguya_res["tags"]), 1)
            self.assertEqual(kaguya_res["tags"][0]["accent"], "emerald")
            self.assertEqual(kaguya_res["tags"][0]["character"], "kaguya")
            self.assertEqual(presets.get_model_group_label("kaguya_v2"), "辉夜 (日文 v2)")
        finally:
            presets.VOICE_PRESETS.pop(temp_preset_id, None)

    def test_p0_race_edit_a_to_b_during_synthesis_publishes_b(self) -> None:
        """P0-1: Editing text A -> B while A is actively synthesizing must publish audio B, never stale A."""
        db.init_db()
        mock_engine = MockTTSEngine(block_on_text="TEXT_A")
        self.assertIsInstance(mock_engine, TTSEnginePort)
        container.set_tts_engine(mock_engine)
        synthesis.start_worker()

        created = tags_service.create_tag(
            TagCreateRequest(title="RaceTest", text="TEXT_A", voice_preset="dny_normal")
        )
        tag_id = created["id"]
        self.assertEqual(created["synth_version"], 1)

        # Wait until worker is inside synthesize_to_file for TEXT_A.
        self.assertTrue(mock_engine.started_event.wait(timeout=5.0))

        # Edit tag to TEXT_B while TEXT_A is actively running.
        updated = tags_service.update_tag(
            tag_id,
            TagUpdateRequest(text="TEXT_B"),
        )
        self.assertEqual(updated["synth_version"], 2)
        self.assertEqual(updated["status"], "queued")

        # Release TEXT_A synthesis so stale commit attempts first, then worker processes TEXT_B.
        mock_engine.release_event.set()

        self._wait_until(
            lambda: (
                (row := db.fetch_tag_by_id(tag_id)) is not None
                and row["status"] == "ready"
                and row["synth_version"] == 2
                and len(mock_engine.calls) == 2
            )
        )

        final_row = db.fetch_tag_by_id(tag_id)
        self.assertIsNotNone(final_row)
        self.assertEqual(final_row["text"], "TEXT_B")
        self.assertEqual(final_row["status"], "ready")
        self.assertEqual(final_row["synth_version"], 2)

        final_audio = config.AUDIO_DIR / final_row["audio_file"]
        self.assertTrue(final_audio.is_file())
        self.assertIn("MOCK_AUDIO:TEXT_B", final_audio.read_text(encoding="utf-8"))

        # Stale audio generated for TEXT_A must have been cleaned up from disk.
        stale_filename = mock_engine.calls[0][2]
        self.assertNotEqual(stale_filename, final_row["audio_file"])
        self.assertFalse((config.AUDIO_DIR / stale_filename).exists())

    def test_p0_race_stale_failure_cannot_overwrite_newer_version(self) -> None:
        """P0-1: Old job A raising an exception after edit to B must NOT overwrite B's state."""
        db.init_db()
        mock_engine = MockTTSEngine(block_on_text="TEXT_A_FAIL", fail_on_text="TEXT_A_FAIL")
        container.set_tts_engine(mock_engine)
        synthesis.start_worker()

        created = tags_service.create_tag(
            TagCreateRequest(title="FailRace", text="TEXT_A_FAIL", voice_preset="dny_normal")
        )
        tag_id = created["id"]
        self.assertTrue(mock_engine.started_event.wait(timeout=5.0))

        updated = tags_service.update_tag(tag_id, TagUpdateRequest(text="TEXT_B_OK"))
        self.assertEqual(updated["synth_version"], 2)
        self.assertEqual(updated["status"], "queued")

        # Release A -> A raises RuntimeError -> stale failure must be ignored -> B runs and succeeds.
        mock_engine.release_event.set()

        self._wait_until(
            lambda: (
                (row := db.fetch_tag_by_id(tag_id)) is not None
                and row["status"] == "ready"
                and row["synth_version"] == 2
            )
        )

        final_row = db.fetch_tag_by_id(tag_id)
        self.assertIsNotNone(final_row)
        self.assertEqual(final_row["status"], "ready")
        self.assertEqual(final_row["error_msg"], "")
        self.assertEqual(final_row["text"], "TEXT_B_OK")
        final_audio = config.AUDIO_DIR / final_row["audio_file"]
        self.assertIn("MOCK_AUDIO:TEXT_B_OK", final_audio.read_text(encoding="utf-8"))

    def test_security_config_and_legacy_spa_routes(self) -> None:
        """Production enforces non-default password; legacy SPA is off by default and restorable via flag."""
        with self.assertRaises(RuntimeError):
            config.validate_security_config(env="production", password="orangepi", explicit=False)
        with self.assertRaises(RuntimeError):
            config.validate_security_config(env="production", password="orangepi", explicit=True)
        with self.assertRaises(RuntimeError):
            config.validate_security_config(env="production", password="   ", explicit=True)

        # Valid production password passes.
        config.validate_security_config(env="production", password="s3cur3-custom-password", explicit=True)
        # Development mode with default password logs warning and passes.
        config.validate_security_config(env="development", password="orangepi", explicit=False)

        mock_engine = MockTTSEngine()
        container.set_tts_engine(mock_engine)

        # Default: legacy SPA disabled -> `/` and `/static/app.js` return 404.
        app_modern = create_app(serve_legacy_spa=False)
        with TestClient(app_modern) as client:
            self.assertEqual(client.get("/").status_code, 404)
            self.assertEqual(client.get("/static/app.js").status_code, 404)

            presets_resp = client.get("/api/presets")
            self.assertEqual(presets_resp.status_code, 200)
            payload: Dict[str, object] = presets_resp.json()
            self.assertIn("presets", payload)
            self.assertIn("characters", payload)
            self.assertIn("model_groups", payload)
            self.assertEqual(
                [c["accent"] for c in payload["characters"]],  # type: ignore[index]
                ["sky", "violet"],
            )

            # Login and exercise warmup / unload through injected TTSEnginePort.
            login_resp = client.post("/api/auth/login", json={"password": config.ADMIN_PASSWORD})
            self.assertEqual(login_resp.status_code, 200)

            warmup_resp = client.post("/api/admin/warmup", json={"preset_id": "dny_normal"})
            self.assertEqual(warmup_resp.status_code, 200)
            self.assertEqual(warmup_resp.json()["loaded_models"], ["dny_v2pro"])

            status_resp = client.get("/api/status")
            self.assertEqual(status_resp.status_code, 200)
            self.assertEqual(status_resp.json()["loaded_models"], ["dny_v2pro"])

            unload_resp = client.post("/api/admin/unload")
            self.assertEqual(unload_resp.status_code, 200)
            self.assertEqual(unload_resp.json()["loaded_models"], [])

        # Opt-in legacy SPA restores `/` and `/static/app.js` (original static/ untouched).
        app_legacy = create_app(serve_legacy_spa=True)
        with TestClient(app_legacy) as client:
            root_resp = client.get("/")
            self.assertEqual(root_resp.status_code, 200)
            self.assertIn("text/html", root_resp.headers.get("content-type", ""))
            self.assertEqual(client.get("/static/app.js").status_code, 200)


if __name__ == "__main__":
    unittest.main()
