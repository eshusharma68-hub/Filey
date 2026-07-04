from __future__ import annotations

import hashlib
import json
import mimetypes
import re
from collections import Counter
from datetime import datetime
from pathlib import Path

from config import ALLOWED_IMAGE_EXTENSIONS, ALLOWED_TEXT_EXTENSIONS, CHUNK_OVERLAP, MAX_PREVIEW_CHARS

try:
    from docx import Document
except Exception:  # pragma: no cover
    Document = None

try:
    import fitz
except Exception:  # pragma: no cover
    fitz = None

try:
    from pypdf import PdfReader
except Exception:  # pragma: no cover
    PdfReader = None

try:
    import pytesseract
except Exception:  # pragma: no cover
    pytesseract = None

try:
    from PIL import Image
except Exception:  # pragma: no cover
    Image = None


STOPWORDS = {
    "about", "after", "again", "also", "and", "are", "because", "been", "before", "being", "between",
    "can", "could", "did", "does", "document", "each", "file", "for", "from", "had", "has", "have",
    "into", "its", "more", "not", "only", "other", "our", "page", "pdf", "should", "than", "that",
    "the", "their", "there", "these", "this", "those", "through", "was", "were", "with", "would",
}


def normalize_text(text: str) -> str:
    return " ".join((text or "").replace("\x00", " ").split())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def extract_image_ocr(path: Path) -> str:
    if not pytesseract or not Image:
        return ""
    try:
        with Image.open(path) as image:
            return normalize_text(pytesseract.image_to_string(image.convert("RGB")))
    except Exception:
        return ""


def _ocr_pdf_pages(path: Path, max_pages: int = 3) -> str:
    if not fitz or not pytesseract or not Image:
        return ""
    pieces = []
    try:
        with fitz.open(path) as doc:
            for page in list(doc)[:max_pages]:
                pix = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
                image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                pieces.append(pytesseract.image_to_string(image))
    except Exception:
        return ""
    return normalize_text("\n".join(pieces))


def extract_pdf(path: Path) -> str:
    text = ""
    if fitz:
        pieces = []
        try:
            with fitz.open(path) as doc:
                for page in doc:
                    pieces.append(page.get_text("text"))
            text = normalize_text("\n".join(pieces))
        except Exception:
            text = ""
    elif PdfReader:
        try:
            reader = PdfReader(str(path))
            text = normalize_text("\n".join(page.extract_text() or "" for page in reader.pages))
        except Exception:
            text = ""
    if len(text) < 40:
        ocr_text = _ocr_pdf_pages(path)
        if ocr_text:
            text = normalize_text(f"{text} {ocr_text}")
    return text


def extract_docx(path: Path) -> str:
    if not Document:
        return ""
    doc = Document(path)
    return normalize_text("\n".join(p.text for p in doc.paragraphs))


def extract_plain(path: Path) -> str:
    return normalize_text(path.read_text(encoding="utf-8", errors="ignore"))


def extract_text(path: str) -> str:
    file_path = Path(path)
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        return extract_pdf(file_path)
    if ext == ".docx":
        return extract_docx(file_path)
    if ext in ALLOWED_TEXT_EXTENSIONS:
        return extract_plain(file_path)
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return extract_image_ocr(file_path)
    return ""


def extract_keywords(text: str, limit: int = 10) -> list[str]:
    words = re.findall(r"[a-zA-Z][a-zA-Z0-9_-]{2,}", normalize_text(text).lower())
    counts = Counter(word for word in words if word not in STOPWORDS)
    return [word for word, _ in counts.most_common(limit)]


def infer_document_type(path: Path, text: str, category: str = "") -> str:
    haystack = f"{path.name} {category} {text[:2000]}".lower()
    patterns = [
        ("Invoice / Receipt", ["invoice", "receipt", "gst", "payment", "amount", "total"]),
        ("Resume / Career Document", ["resume", "curriculum vitae", "cv", "experience", "skills"]),
        ("Academic Notes", ["dbms", "lecture", "assignment", "semester", "syllabus", "practical"]),
        ("Project Document", ["project", "architecture", "implementation", "module", "dataset"]),
        ("Spreadsheet / Data", [".csv", "rows", "columns", "table"]),
        ("Image / Screenshot", ["screenshot", "photo", "image", ".png", ".jpg", ".jpeg"]),
    ]
    for label, tokens in patterns:
        if any(token in haystack for token in tokens):
            return label
    if path.suffix.lower() in ALLOWED_IMAGE_EXTENSIONS:
        return "Image"
    if path.suffix.lower() == ".pdf":
        return "PDF Document"
    if path.suffix.lower() == ".docx":
        return "Word Document"
    return "Text Document"


def summarize_text(text: str, name: str = "", category: str = "") -> dict:
    clean = normalize_text(text)
    keywords = extract_keywords(f"{name} {category} {clean}", limit=10)
    if not clean:
        bullets = [f"No readable text was extracted from {name or 'this file'}."]
    else:
        sentences = re.split(r"(?<=[.!?])\s+", clean)
        sentences = [sentence.strip() for sentence in sentences if len(sentence.strip()) > 25]
        if not sentences:
            sentences = [clean[:220]]
        scored = []
        keyword_set = set(keywords)
        for index, sentence in enumerate(sentences[:80]):
            tokens = set(re.findall(r"[a-zA-Z][a-zA-Z0-9_-]{2,}", sentence.lower()))
            score = len(tokens & keyword_set) + max(0, 3 - index * 0.08)
            scored.append((score, index, sentence))
        selected = sorted(sorted(scored, reverse=True)[:6], key=lambda item: item[1])
        bullets = [sentence[:240] for _, _, sentence in selected[: max(3, min(6, len(selected)))]]
    while len(bullets) < 3:
        if keywords:
            bullets.append(f"Key terms include {', '.join(keywords[: min(5, len(keywords))])}.")
        elif category:
            bullets.append(f"The file is categorized as {category}.")
        else:
            bullets.append("Additional detail is limited because the extracted text is short.")
        if len(set(bullets)) < len(bullets):
            bullets[-1] = f"Document reference: {name or 'local file'}."
            if len(set(bullets)) < len(bullets):
                bullets[-1] = "Additional detail is limited because the extracted text is short."
    topics = keywords[:5] or [category.lower()] if category else keywords[:5]
    return {
        "summary": json.dumps(bullets),
        "key_topics": json.dumps(topics),
        "keywords": json.dumps(keywords),
    }


def file_metadata(path: Path) -> str:
    stat = path.stat()
    return json.dumps(
        {
            "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(timespec="seconds"),
            "created": datetime.fromtimestamp(stat.st_ctime).isoformat(timespec="seconds"),
            "size": stat.st_size,
        }
    )


def file_record(path: Path, category: str = "", extracted_text: str = "") -> dict:
    mime_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    ext = path.suffix.lower()
    ocr_text = extracted_text if ext in ALLOWED_IMAGE_EXTENSIONS else ""
    preview = normalize_text(extracted_text)[:MAX_PREVIEW_CHARS]
    summary_payload = summarize_text(extracted_text, path.name, category) if extracted_text else {
        "summary": "",
        "key_topics": "[]",
        "keywords": "[]",
    }
    return {
        "path": str(path.resolve()),
        "name": path.name,
        "extension": ext,
        "size": path.stat().st_size,
        "mime_type": mime_type,
        "category": category,
        "extracted_text": extracted_text,
        "ocr_text": ocr_text,
        "preview": preview,
        "is_image": ext in ALLOWED_IMAGE_EXTENSIONS,
        "sha256": sha256_file(path),
        "summary": summary_payload["summary"],
        "key_topics": summary_payload["key_topics"],
        "keywords": summary_payload["keywords"],
        "document_type": infer_document_type(path, extracted_text, category),
        "metadata_json": file_metadata(path),
    }


def chunk_text(text: str, size: int = 500, overlap: int = CHUNK_OVERLAP) -> list[str]:
    clean = normalize_text(text)
    if not clean:
        return []
    chunks = []
    step = max(1, size - overlap)
    for start in range(0, len(clean), step):
        chunk = clean[start : start + size]
        if chunk:
            chunks.append(chunk)
        if start + size >= len(clean):
            break
    return chunks
