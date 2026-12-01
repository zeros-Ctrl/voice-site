import sqlite3
import time
from contextlib import contextmanager

from src.config import AUDIO_DIR, DB_PATH
from tts_engine import VOICE_PRESETS


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def db_connection():
    conn = get_db()
    try:
        yield conn
    finally:
        conn.close()


def init_db():
    with db_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tags (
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
        conn.commit()
        cnt = conn.execute("SELECT COUNT(*) FROM tags").fetchone()[0]
        if cnt == 0:
            now = time.time()
            seed_items = [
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
            ]
            for title, text, preset, lang, speed, cat, fname, dur in seed_items:
                has_audio = (AUDIO_DIR / fname).exists()
                conn.execute(
                    """
                    INSERT INTO tags (
                        title, text, voice_preset, text_lang, speed_factor, category,
                        status, error_msg, audio_file, audio_duration, synth_seconds,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, 0.0, ?, ?)
                    """,
                    (
                        title,
                        text,
                        preset,
                        lang,
                        speed,
                        cat,
                        "ready" if has_audio else "queued",
                        fname if has_audio else "",
                        dur if has_audio else 0.0,
                        now,
                        now,
                    ),
                )
            conn.commit()
        else:
            conn.execute("UPDATE tags SET status='queued' WHERE status='synthesizing'")
            conn.commit()


def serialize_tag(row: sqlite3.Row) -> dict:
    d = dict(row)
    preset = VOICE_PRESETS.get(d["voice_preset"], {})
    d["preset_name"] = preset.get("name", d["voice_preset"])
    d["preset_short"] = preset.get("short_name", d["voice_preset"])
    d["preset_badge"] = preset.get("badge", "")
    d["accent"] = preset.get("accent", "dny")
    d["audio_url"] = f"/api/audio/{d['audio_file']}" if d.get("audio_file") and d["status"] == "ready" else ""
    return d


def fetch_queued_tag_ids():
    with db_connection() as conn:
        rows = conn.execute("SELECT id FROM tags WHERE status='queued' ORDER BY id ASC").fetchall()
        return [r["id"] for r in rows]


def fetch_tag_counts():
    with db_connection() as conn:
        total_tags = conn.execute("SELECT COUNT(*) FROM tags").fetchone()[0]
        ready_tags = conn.execute("SELECT COUNT(*) FROM tags WHERE status='ready'").fetchone()[0]
        return total_tags, ready_tags


def fetch_tags(voice="", category="", q=""):
    with db_connection() as conn:
        sql = "SELECT * FROM tags WHERE 1=1"
        params = []
        if voice == "dny":
            sql += " AND voice_preset LIKE 'dny_%'"
        elif voice == "yukino":
            sql += " AND voice_preset LIKE 'yukino_%'"
        elif voice in VOICE_PRESETS:
            sql += " AND voice_preset = ?"
            params.append(voice)
        if category:
            sql += " AND category = ?"
            params.append(category)
        if q.strip():
            like = f"%{q.strip()}%"
            sql += " AND (title LIKE ? OR text LIKE ? OR category LIKE ?)"
            params.extend([like, like, like])
        sql += " ORDER BY id DESC"
        return conn.execute(sql, params).fetchall()


def fetch_categories():
    with db_connection() as conn:
        cat_rows = conn.execute("SELECT DISTINCT category FROM tags ORDER BY category").fetchall()
        return [r["category"] for r in cat_rows if r["category"]]


def fetch_tag_by_id(tag_id):
    with db_connection() as conn:
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def tag_exists(tag_id):
    with db_connection() as conn:
        return conn.execute("SELECT id FROM tags WHERE id=?", (tag_id,)).fetchone() is not None


def insert_tag(title, text, voice_preset, text_lang, speed_factor, category, now):
    with db_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO tags (
                title, text, voice_preset, text_lang, speed_factor, category,
                status, error_msg, audio_file, audio_duration, synth_seconds,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'queued', '', '', 0.0, 0.0, ?, ?)
            """,
            (title, text, voice_preset, text_lang, speed_factor, category, now, now),
        )
        tag_id = cur.lastrowid
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def update_tag_record(tag_id, title, text, voice_preset, text_lang, speed_factor, category, status, error_msg, updated_at):
    with db_connection() as conn:
        conn.execute(
            """
            UPDATE tags
            SET title=?, text=?, voice_preset=?, text_lang=?, speed_factor=?, category=?, status=?, error_msg=?, updated_at=?
            WHERE id=?
            """,
            (title, text, voice_preset, text_lang, speed_factor, category, status, error_msg, updated_at, tag_id),
        )
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def mark_tag_queued(tag_id, updated_at):
    with db_connection() as conn:
        conn.execute(
            "UPDATE tags SET status='queued', error_msg='', updated_at=? WHERE id=?",
            (updated_at, tag_id),
        )
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def mark_tag_synthesizing(tag_id, updated_at):
    with db_connection() as conn:
        conn.execute(
            "UPDATE tags SET status='synthesizing', error_msg='', updated_at=? WHERE id=?",
            (updated_at, tag_id),
        )
        conn.commit()


def mark_tag_ready(tag_id, audio_file, audio_duration, synth_seconds, updated_at):
    with db_connection() as conn:
        conn.execute(
            """
            UPDATE tags
            SET status='ready', error_msg='', audio_file=?, audio_duration=?, synth_seconds=?, updated_at=?
            WHERE id=?
            """,
            (audio_file, audio_duration, synth_seconds, updated_at, tag_id),
        )
        conn.commit()


def mark_tag_failed(tag_id, error_msg, updated_at):
    with db_connection() as conn:
        conn.execute(
            "UPDATE tags SET status='failed', error_msg=?, updated_at=? WHERE id=?",
            (error_msg, updated_at, tag_id),
        )
        conn.commit()


def delete_tag_record(tag_id):
    with db_connection() as conn:
        conn.execute("DELETE FROM tags WHERE id=?", (tag_id,))
        conn.commit()


__all__ = [
    "get_db",
    "db_connection",
    "init_db",
    "serialize_tag",
    "fetch_queued_tag_ids",
    "fetch_tag_counts",
    "fetch_tags",
    "fetch_categories",
    "fetch_tag_by_id",
    "tag_exists",
    "insert_tag",
    "update_tag_record",
    "mark_tag_queued",
    "mark_tag_synthesizing",
    "mark_tag_ready",
    "mark_tag_failed",
    "delete_tag_record",
]
