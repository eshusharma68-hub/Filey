from pathlib import Path

from config import ALLOWED_IMAGE_EXTENSIONS, ALLOWED_TEXT_EXTENSIONS
from classifier.classifier import classifier
from database.db import log_operation, upsert_file
from utils.text import extract_text, file_record


def index_file(path: Path) -> dict | None:
    supported = ALLOWED_TEXT_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS
    if not path.is_file() or path.suffix.lower() not in supported:
        return None
    try:
        text = extract_text(str(path))
    except Exception as exc:
        text = ""
        log_operation(str(path), path.name, "INDEX_WARNING", "", f"Text extraction failed: {exc}")
    category, confidence = classifier.predict(path.name, text)
    record = file_record(path, category=category, extracted_text=text)
    record["confidence"] = confidence
    record["id"] = upsert_file(record)
    return record


def scan_folder(folder: str) -> list[dict]:
    root = Path(folder).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise ValueError(f"Folder does not exist: {folder}")

    indexed = []
    supported = ALLOWED_TEXT_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in supported:
            continue
        record = index_file(path)
        if record:
            indexed.append(record)
    log_operation(str(root), root.name, "SCAN", "", f"Indexed {len(indexed)} supported files")
    return indexed
