from pathlib import Path
import shutil

from config import ALLOWED_IMAGE_EXTENSIONS, ALLOWED_TEXT_EXTENSIONS, CATEGORIES
from database.db import get_db, log_operation
from utils.scanner import index_file
from classifier.classifier import classifier
from utils.text import extract_text


def organize_folder(folder: str) -> list[dict]:
    root = Path(folder).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise ValueError(f"Folder does not exist: {folder}")

    category_dirs = {category: root / category for category in CATEGORIES}
    for directory in category_dirs.values():
        directory.mkdir(exist_ok=True)

    moved = []
    supported = ALLOWED_TEXT_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS
    for path in list(root.iterdir()):
        if not path.is_file() or path.suffix.lower() not in supported:
            continue
        text = extract_text(str(path))
        category, confidence = classifier.predict(path.name, text)
        target = category_dirs.get(category, root / category) / path.name
        counter = 1
        while target.exists():
            target = target.with_name(f"{target.stem}-{counter}{target.suffix}")
            counter += 1
        shutil.move(str(path), str(target))
        record = index_file(target)
        if not record:
            continue
        record["confidence"] = confidence
        log_operation(str(target), target.name, "MOVED", category, f"Moved from {path}")
        moved.append(record)
    return moved


def history(limit: int = 30) -> list[dict]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM operations ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]
