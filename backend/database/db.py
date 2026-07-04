import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from config import DATA_DIR, DB_PATH


def utc_now() -> str:
    return datetime.utcnow().isoformat(timespec="seconds") + "Z"


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.executescript(schema)
        _ensure_columns(conn)
        conn.commit()


def _ensure_columns(conn: sqlite3.Connection) -> None:
    table_columns = {
        table: {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        for table in ("indexed_files", "embeddings")
    }
    indexed_columns = {
        "ocr_text": "TEXT",
        "sha256": "TEXT",
        "summary": "TEXT",
        "key_topics": "TEXT",
        "keywords": "TEXT",
        "document_type": "TEXT",
        "metadata_json": "TEXT",
    }
    for column, column_type in indexed_columns.items():
        if column not in table_columns["indexed_files"]:
            conn.execute(f"ALTER TABLE indexed_files ADD COLUMN {column} {column_type}")
    if "source_hash" not in table_columns["embeddings"]:
        conn.execute("ALTER TABLE embeddings ADD COLUMN source_hash TEXT")


@contextmanager
def get_db():
    init_db()
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def upsert_file(record: dict) -> int:
    now = utc_now()
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM indexed_files WHERE path = ?", (record["path"],)).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE indexed_files
                SET name=?, extension=?, size=?, mime_type=?, category=?, extracted_text=?,
                    ocr_text=?, preview=?, is_image=?, sha256=?, summary=?, key_topics=?,
                    keywords=?, document_type=?, metadata_json=?, updated_at=?
                WHERE path=?
                """,
                (
                    record["name"],
                    record.get("extension"),
                    record.get("size", 0),
                    record.get("mime_type"),
                    record.get("category"),
                    record.get("extracted_text", ""),
                    record.get("ocr_text", ""),
                    record.get("preview", ""),
                    int(record.get("is_image", False)),
                    record.get("sha256", ""),
                    record.get("summary", ""),
                    record.get("key_topics", ""),
                    record.get("keywords", ""),
                    record.get("document_type", ""),
                    record.get("metadata_json", ""),
                    now,
                    record["path"],
                ),
            )
            return int(existing["id"])

        cur = conn.execute(
            """
            INSERT INTO indexed_files
            (path, name, extension, size, mime_type, category, extracted_text, ocr_text, preview,
             is_image, sha256, summary, key_topics, keywords, document_type, metadata_json, indexed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["path"],
                record["name"],
                record.get("extension"),
                record.get("size", 0),
                record.get("mime_type"),
                record.get("category"),
                record.get("extracted_text", ""),
                record.get("ocr_text", ""),
                record.get("preview", ""),
                int(record.get("is_image", False)),
                record.get("sha256", ""),
                record.get("summary", ""),
                record.get("key_topics", ""),
                record.get("keywords", ""),
                record.get("document_type", ""),
                record.get("metadata_json", ""),
                now,
                now,
            ),
        )
        return int(cur.lastrowid)


def log_operation(file_path: str, file_name: str, action: str, category: str = "", details: str = "") -> None:
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO operations (file_path, file_name, action, category, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (file_path, file_name, action, category, details, utc_now()),
        )
