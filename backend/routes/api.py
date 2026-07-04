from __future__ import annotations

import json
import platform
import subprocess
from pathlib import Path

from flask import Blueprint, jsonify, request, send_file
from werkzeug.utils import secure_filename

from config import ALLOWED_IMAGE_EXTENSIONS, ALLOWED_TEXT_EXTENSIONS, UPLOAD_DIR
from classifier.classifier import classifier
from database.db import get_db, init_db, utc_now
from image_search.clip_search import image_retriever
from rag.chat import chat
from retrieval.semantic import semantic_retriever
from utils.organizer import history, organize_folder
from utils.scanner import index_file, scan_folder
from utils.text import file_metadata, infer_document_type, sha256_file, summarize_text

api = Blueprint("api", __name__)


def payload() -> dict:
    return request.get_json(silent=True) or {}


def int_payload(name: str, default: int, minimum: int = 1, maximum: int = 50) -> int:
    try:
        value = int(payload().get(name, default))
    except (TypeError, ValueError):
        return default
    return max(minimum, min(maximum, value))


def parse_json(value, fallback):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except Exception:
        return fallback


def serialize_file(row) -> dict:
    item = dict(row)
    item["is_image"] = bool(item.get("is_image"))
    item["summary_bullets"] = parse_json(item.get("summary"), [])
    item["key_topics_list"] = parse_json(item.get("key_topics"), [])
    item["keywords_list"] = parse_json(item.get("keywords"), [])
    item["metadata"] = parse_json(item.get("metadata_json"), {})
    return item


def refresh_indexes() -> dict:
    text_chunks = semantic_retriever.rebuild()
    image_embeddings = image_retriever.ensure_indexed()
    return {"text_chunks": text_chunks, "image_embeddings": image_embeddings}


# --- File-existence handling -------------------------------------------------
# Two distinct concerns, kept separate on purpose:
#   1. filter_existing()  -> READ-ONLY. Used inside GET handlers to hide rows
#                             whose backing file is gone, without touching the DB.
#   2. cleanup_missing_files() -> MUTATING. Actually deletes stale rows. Only
#                             called after actions that already write to the DB
#                             (scan / upload / organize), never from a GET route.

def filter_existing(rows) -> list:
    """Return only rows whose backing file still exists. Does not touch the DB."""
    return [row for row in rows if Path(row["path"]).is_file()]


def cleanup_missing_files() -> int:
    """Delete DB rows whose backing file no longer exists on disk.
    Call this after scan/upload/organize, not from GET handlers."""
    with get_db() as conn:
        rows = conn.execute("SELECT id, path FROM indexed_files").fetchall()
        dead_ids = [row["id"] for row in rows if not Path(row["path"]).is_file()]
        if dead_ids:
            conn.executemany("DELETE FROM embeddings WHERE file_id = ?", [(i,) for i in dead_ids])
            conn.executemany("DELETE FROM indexed_files WHERE id = ?", [(i,) for i in dead_ids])
    return len(dead_ids)


def remove_if_missing(file_id: int, path: Path) -> bool:
    """Single-row check used by lookup endpoints that have already fetched a
    row. Returns True if the file exists, False if it was missing (and the
    row has been deleted)."""
    if path.is_file():
        return True
    with get_db() as conn:
        conn.execute("DELETE FROM embeddings WHERE file_id = ?", (file_id,))
        conn.execute("DELETE FROM indexed_files WHERE id = ?", (file_id,))
    return False


def backfill_missing_metadata(limit: int = 250) -> int:
    updated = 0
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, path, name, category, extracted_text, sha256, metadata_json, document_type
            FROM indexed_files
            WHERE sha256 IS NULL OR sha256 = '' OR metadata_json IS NULL OR metadata_json = ''
               OR document_type IS NULL OR document_type = ''
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        for row in rows:
            path = Path(row["path"])
            if not path.is_file():
                continue
            sha = row["sha256"] or sha256_file(path)
            metadata = row["metadata_json"] or file_metadata(path)
            document_type = row["document_type"] or infer_document_type(path, row["extracted_text"] or "", row["category"] or "")
            conn.execute(
                """
                UPDATE indexed_files
                SET sha256 = ?, metadata_json = ?, document_type = ?
                WHERE id = ?
                """,
                (sha, metadata, document_type, row["id"]),
            )
            updated += 1
    return updated


def unique_upload_target(filename: str) -> Path:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    name = secure_filename(filename) or "uploaded-file"
    target = UPLOAD_DIR / name
    counter = 1
    while target.exists():
        target = UPLOAD_DIR / f"{target.stem}-{counter}{target.suffix}"
        counter += 1
    return target


@api.get("/health")
def health():
    init_db()
    return jsonify({"ok": True, "service": "Filey"})


@api.post("/scan")
def scan():
    folder = payload().get("folder")
    if not folder:
        return jsonify({"error": "folder is required"}), 400
    try:
        indexed = scan_folder(folder)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    cleanup_missing_files()
    indexes = refresh_indexes()
    return jsonify({"indexed_count": len(indexed), "files": indexed, **indexes})


@api.post("/organize")
def organize():
    folder = payload().get("folder")
    if not folder:
        return jsonify({"error": "folder is required"}), 400
    try:
        moved = organize_folder(folder)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    cleanup_missing_files()
    indexes = refresh_indexes()
    return jsonify({"moved_count": len(moved), "files": moved, **indexes})


@api.post("/search")
def search():
    query = payload().get("query", "")
    top_k = int_payload("top_k", 5)
    return jsonify({"query": query, "results": semantic_retriever.search(query, top_k)})


@api.post("/image-search")
def image_search():
    query = payload().get("query", "")
    top_k = int_payload("top_k", 5)
    return jsonify({"query": query, "results": image_retriever.search(query, top_k)})


@api.post("/upload")
def upload():
    files = request.files.getlist("files")
    if not files:
        return jsonify({"error": "No files were uploaded"}), 400
    supported = ALLOWED_TEXT_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS
    indexed = []
    skipped = []
    for incoming in files:
        target = unique_upload_target(incoming.filename)
        if target.suffix.lower() not in supported:
            skipped.append({"name": incoming.filename, "reason": "Unsupported format"})
            continue
        incoming.save(target)
        record = index_file(target)
        if record:
            indexed.append(record)
    cleanup_missing_files()
    indexes = refresh_indexes()
    return jsonify({"uploaded_count": len(indexed), "skipped": skipped, "files": indexed, **indexes})


@api.post("/chat")
def chat_route():
    query = payload().get("query", "")
    if not query:
        return jsonify({"error": "query is required"}), 400
    return jsonify(chat(query))


@api.get("/history")
def operations():
    return jsonify({"operations": history()})


@api.get("/files")
def files():
    backfill_missing_metadata()
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM indexed_files ORDER BY updated_at DESC").fetchall()
    alive = filter_existing(rows)
    return jsonify({"files": [serialize_file(row) for row in alive]})


@api.get("/file/<int:file_id>")
def file_detail(file_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM indexed_files WHERE id = ?", (file_id,)).fetchone()
    if not row:
        return jsonify({"error": "file not found"}), 404
    if not remove_if_missing(file_id, Path(row["path"])):
        return jsonify({"error": "file not found"}), 404
    return jsonify({"file": serialize_file(row)})


@api.get("/file-preview/<int:file_id>")
def file_preview(file_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT path, mime_type FROM indexed_files WHERE id = ?", (file_id,)).fetchone()
    if not row:
        return jsonify({"error": "file not found"}), 404
    path = Path(row["path"])
    if not remove_if_missing(file_id, path):
        return jsonify({"error": "File removed from disk"}), 404
    return send_file(path, mimetype=row["mime_type"], conditional=True, as_attachment=False, download_name=path.name)


@api.post("/open-file/<int:file_id>")
def open_file(file_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT path FROM indexed_files WHERE id = ?", (file_id,)).fetchone()
    if not row:
        return jsonify({"error": "file not found"}), 404
    path = Path(row["path"])
    if not remove_if_missing(file_id, path):
        return jsonify({"error": "local file is no longer available"}), 404
    system = platform.system()
    try:
        if system == "Darwin":
            subprocess.Popen(["open", str(path)])
        elif system == "Windows":
            subprocess.Popen(["cmd", "/c", "start", "", str(path)])
        else:
            subprocess.Popen(["xdg-open", str(path)])
    except Exception as exc:
        return jsonify({"error": f"Could not open file: {exc}"}), 500
    return jsonify({"ok": True})


@api.post("/summary/<int:file_id>")
def generate_summary(file_id: int):
    force = bool(payload().get("force", False))
    with get_db() as conn:
        row = conn.execute("SELECT * FROM indexed_files WHERE id = ?", (file_id,)).fetchone()
        if not row:
            return jsonify({"error": "file not found"}), 404
        if not Path(row["path"]).is_file():
            conn.execute("DELETE FROM indexed_files WHERE id = ?", (file_id,))
            return jsonify({"error": "file not found"}), 404
        cached_summary = parse_json(row["summary"], [])
        if row["summary"] and len(cached_summary) >= 3 and not force:
            return jsonify({"file": serialize_file(row), "cached": True})
        text = " ".join(str(row[key] or "") for key in ("extracted_text", "ocr_text", "preview"))
        summary = summarize_text(text, row["name"], row["category"])
        document_type = row["document_type"] or infer_document_type(Path(row["path"]), text, row["category"])
        conn.execute(
            """
            UPDATE indexed_files
            SET summary = ?, key_topics = ?, keywords = ?, document_type = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                summary["summary"],
                summary["key_topics"],
                summary["keywords"],
                document_type,
                utc_now(),
                file_id,
            ),
        )
        updated = conn.execute("SELECT * FROM indexed_files WHERE id = ?", (file_id,)).fetchone()
    # Keep both indexes in sync: text content changed (summary/keywords), and
    # image search relies on the same ensure_indexed() call to stay current.
    semantic_retriever.rebuild()
    image_retriever.ensure_indexed()
    return jsonify({"file": serialize_file(updated), "cached": False})


@api.get("/analytics")
def analytics():
    backfill_missing_metadata()
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM indexed_files ORDER BY size DESC").fetchall()
        operations = conn.execute("SELECT * FROM operations ORDER BY id DESC LIMIT 8").fetchall()
    rows = filter_existing(rows)
    image_retriever.ensure_indexed()
    files_data = [dict(row) for row in rows]
    total_size = sum(file.get("size") or 0 for file in files_data)
    category_counts = {}
    folders = set()
    for file in files_data:
        category = file.get("category") or "Unsorted"
        category_counts[category] = category_counts.get(category, 0) + 1
        folders.add(str(Path(file["path"]).parent))
    hash_counts = {}
    for file in files_data:
        sha = file.get("sha256")
        if sha:
            hash_counts[sha] = hash_counts.get(sha, 0) + 1
    largest = [serialize_file(row) for row in rows[:5]]
    most_common = max(category_counts.items(), key=lambda item: item[1])[0] if category_counts else "None"
    return jsonify(
        {
            "total_files": len(files_data),
            "images": sum(1 for file in files_data if file.get("is_image")),
            "documents": sum(1 for file in files_data if not file.get("is_image")),
            "folders": len(folders),
            "average_file_size": round(total_size / max(1, len(files_data)), 2),
            "largest_files": largest,
            "category_distribution": category_counts,
            "recent_activity": [dict(row) for row in operations],
            "most_common_category": most_common,
            "duplicate_count": sum(count - 1 for count in hash_counts.values() if count > 1),
        }
    )


@api.get("/duplicates")
def duplicates():
    backfill_missing_metadata()
    with get_db() as conn:
        exact_hashes = conn.execute(
            """
            SELECT sha256
            FROM indexed_files
            WHERE sha256 IS NOT NULL AND sha256 != ''
            GROUP BY sha256
            HAVING COUNT(*) > 1
            """
        ).fetchall()
        same_names = conn.execute(
            """
            SELECT name
            FROM indexed_files
            GROUP BY lower(name)
            HAVING COUNT(*) > 1
            """
        ).fetchall()
        exact_groups = []
        for item in exact_hashes:
            rows = conn.execute(
                "SELECT * FROM indexed_files WHERE sha256 = ? ORDER BY indexed_at ASC",
                (item["sha256"],),
            ).fetchall()
            rows = filter_existing(rows)
            if len(rows) > 1:
                exact_groups.append({"sha256": item["sha256"], "files": [serialize_file(row) for row in rows]})
        name_groups = []
        for item in same_names:
            rows = conn.execute(
                "SELECT * FROM indexed_files WHERE lower(name) = lower(?) ORDER BY indexed_at ASC",
                (item["name"],),
            ).fetchall()
            rows = filter_existing(rows)
            if len(rows) > 1:
                name_groups.append({"name": item["name"], "files": [serialize_file(row) for row in rows]})
    return jsonify({"exact_groups": exact_groups, "same_name_groups": name_groups})


@api.post("/train-classifier")
def train_classifier():
    data = payload()
    metrics = classifier.train(data.get("csv_path"), neural=bool(data.get("neural", True)))
    return jsonify({"metrics": metrics})


@api.get("/classifier-metrics")
def classifier_metrics():
    return jsonify({"metrics": classifier.metrics})


@api.post("/evaluate-retrieval")
def evaluate_retrieval():
    cases = payload().get("cases") or [
        {"query": "which sql practical used inner join", "expected": "education_dbms"},
        {"query": "project architecture with flask react faiss", "expected": "project_notes"},
        {"query": "tax payment invoice bank transfer", "expected": "finance_invoice"},
    ]
    return jsonify(semantic_retriever.evaluate(cases, top_k=int_payload("top_k", 5)))
