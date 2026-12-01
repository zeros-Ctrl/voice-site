"""Pure SQLite persistence and idempotent schema migration layer.

This module intentionally has zero knowledge of voice presets, ML engines,
or HTTP presentation DTO fields.
"""

import sqlite3
import time
from contextlib import contextmanager
from typing import Iterable, List, Optional, Sequence, Tuple

import src.config as config

SeedTagRecord = Tuple[str, str, str, str, float, str, str, float]

_SCHEMA_MIGRATIONS: Tuple[Tuple[str, str], ...] = (
    ("synth_version", "INTEGER NOT NULL DEFAULT 1"),
)


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(config.DB_PATH), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def db_connection():
    conn = get_db()
    try:
        yield conn
    finally:
        conn.close()


def _migrate_tags_schema(conn: sqlite3.Connection) -> None:
    existing_columns = {
        row["name"] for row in conn.execute("PRAGMA table_info(tags)").fetchall()
    }
    for column_name, column_def in _SCHEMA_MIGRATIONS:
        if column_name not in existing_columns:
            conn.execute(f"ALTER TABLE tags ADD COLUMN {column_name} {column_def}")


def init_db(seed_items: Optional[Iterable[SeedTagRecord]] = None) -> None:
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    config.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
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
                synth_version INTEGER NOT NULL DEFAULT 1,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )
        _migrate_tags_schema(conn)
        conn.commit()

        cnt = conn.execute("SELECT COUNT(*) FROM tags").fetchone()[0]
        if cnt == 0:
            if seed_items:
                now = time.time()
                for title, text, preset, lang, speed, cat, fname, dur in seed_items:
                    has_audio = bool(fname) and (config.AUDIO_DIR / fname).exists()
                    conn.execute(
                        """
                        INSERT INTO tags (
                            title, text, voice_preset, text_lang, speed_factor, category,
                            status, error_msg, audio_file, audio_duration, synth_seconds,
                            synth_version, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, 0.0, 1, ?, ?)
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


def fetch_queued_tag_ids() -> List[int]:
    with db_connection() as conn:
        rows = conn.execute(
            "SELECT id FROM tags WHERE status='queued' ORDER BY id ASC"
        ).fetchall()
        return [r["id"] for r in rows]


def fetch_tag_counts() -> Tuple[int, int]:
    with db_connection() as conn:
        total_tags = conn.execute("SELECT COUNT(*) FROM tags").fetchone()[0]
        ready_tags = conn.execute(
            "SELECT COUNT(*) FROM tags WHERE status='ready'"
        ).fetchone()[0]
        return total_tags, ready_tags


def fetch_tags(
    preset_ids: Optional[Sequence[str]] = None,
    category: str = "",
    q: str = "",
) -> List[sqlite3.Row]:
    if preset_ids is not None and len(preset_ids) == 0:
        return []

    with db_connection() as conn:
        sql = "SELECT * FROM tags WHERE 1=1"
        params: List[object] = []

        if preset_ids is not None:
            placeholders = ", ".join("?" for _ in preset_ids)
            sql += f" AND voice_preset IN ({placeholders})"
            params.extend(preset_ids)

        if category:
            sql += " AND category = ?"
            params.append(category)

        if q.strip():
            like = f"%{q.strip()}%"
            sql += " AND (title LIKE ? OR text LIKE ? OR category LIKE ?)"
            params.extend([like, like, like])

        sql += " ORDER BY id DESC"
        return conn.execute(sql, params).fetchall()


def fetch_categories() -> List[str]:
    with db_connection() as conn:
        cat_rows = conn.execute(
            "SELECT DISTINCT category FROM tags ORDER BY category"
        ).fetchall()
        return [r["category"] for r in cat_rows if r["category"]]


def fetch_tag_by_id(tag_id: int) -> Optional[sqlite3.Row]:
    with db_connection() as conn:
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def tag_exists(tag_id: int) -> bool:
    with db_connection() as conn:
        return (
            conn.execute("SELECT id FROM tags WHERE id=?", (tag_id,)).fetchone()
            is not None
        )


def insert_tag(
    title: str,
    text: str,
    voice_preset: str,
    text_lang: str,
    speed_factor: float,
    category: str,
    now: float,
) -> sqlite3.Row:
    with db_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO tags (
                title, text, voice_preset, text_lang, speed_factor, category,
                status, error_msg, audio_file, audio_duration, synth_seconds,
                synth_version, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'queued', '', '', 0.0, 0.0, 1, ?, ?)
            """,
            (title, text, voice_preset, text_lang, speed_factor, category, now, now),
        )
        tag_id = cur.lastrowid
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def update_tag_record(
    tag_id: int,
    title: str,
    text: str,
    voice_preset: str,
    text_lang: str,
    speed_factor: float,
    category: str,
    bump_version: bool,
    updated_at: float,
) -> Optional[sqlite3.Row]:
    with db_connection() as conn:
        if bump_version:
            conn.execute(
                """
                UPDATE tags
                SET title=?, text=?, voice_preset=?, text_lang=?, speed_factor=?, category=?,
                    status='queued', error_msg='', synth_version=synth_version + 1, updated_at=?
                WHERE id=?
                """,
                (
                    title,
                    text,
                    voice_preset,
                    text_lang,
                    speed_factor,
                    category,
                    updated_at,
                    tag_id,
                ),
            )
        else:
            conn.execute(
                """
                UPDATE tags
                SET title=?, category=?, updated_at=?
                WHERE id=?
                """,
                (title, category, updated_at, tag_id),
            )
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def mark_tag_queued(tag_id: int, updated_at: float) -> Optional[sqlite3.Row]:
    with db_connection() as conn:
        conn.execute(
            """
            UPDATE tags
            SET status='queued', error_msg='', synth_version=synth_version + 1, updated_at=?
            WHERE id=?
            """,
            (updated_at, tag_id),
        )
        conn.commit()
        return conn.execute("SELECT * FROM tags WHERE id=?", (tag_id,)).fetchone()


def mark_tag_synthesizing(tag_id: int, synth_version: int, updated_at: float) -> bool:
    with db_connection() as conn:
        cur = conn.execute(
            """
            UPDATE tags
            SET status='synthesizing', error_msg='', updated_at=?
            WHERE id=? AND synth_version=? AND status='queued'
            """,
            (updated_at, tag_id, synth_version),
        )
        conn.commit()
        return cur.rowcount > 0


def mark_tag_ready(
    tag_id: int,
    synth_version: int,
    audio_file: str,
    audio_duration: float,
    synth_seconds: float,
    updated_at: float,
) -> bool:
    with db_connection() as conn:
        cur = conn.execute(
            """
            UPDATE tags
            SET status='ready', error_msg='', audio_file=?, audio_duration=?, synth_seconds=?, updated_at=?
            WHERE id=? AND synth_version=?
            """,
            (
                audio_file,
                audio_duration,
                synth_seconds,
                updated_at,
                tag_id,
                synth_version,
            ),
        )
        conn.commit()
        return cur.rowcount > 0


def mark_tag_failed(
    tag_id: int,
    synth_version: int,
    error_msg: str,
    updated_at: float,
) -> bool:
    with db_connection() as conn:
        cur = conn.execute(
            """
            UPDATE tags
            SET status='failed', error_msg=?, updated_at=?
            WHERE id=? AND synth_version=?
            """,
            (error_msg, updated_at, tag_id, synth_version),
        )
        conn.commit()
        return cur.rowcount > 0


def delete_tag_record(tag_id: int) -> None:
    with db_connection() as conn:
        conn.execute("DELETE FROM tags WHERE id=?", (tag_id,))
        conn.commit()


__all__ = [
    "SeedTagRecord",
    "get_db",
    "db_connection",
    "init_db",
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
