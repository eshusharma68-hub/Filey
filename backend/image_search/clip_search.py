from __future__ import annotations

import pickle
import re
from pathlib import Path

import numpy as np
from PIL import Image

try:
    import torch
except Exception:  # pragma: no cover
    torch = None

try:
    from transformers import CLIPModel, CLIPProcessor
except Exception:  # pragma: no cover
    CLIPModel = None
    CLIPProcessor = None

from database.db import get_db, utc_now


class ImageRetriever:
    MIN_SIMILARITY = 0.18

    def __init__(self) -> None:
        self.model = None
        self.processor = None
        self.device = "cpu"
        if CLIPModel and CLIPProcessor and torch:
            try:
                self.device = "cuda" if torch.cuda.is_available() else "cpu"
                self.model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32", local_files_only=True).to(self.device)
                self.processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32", local_files_only=True)
                self.model.eval()
            except Exception:
                self.model = None
                self.processor = None

    @property
    def available(self) -> bool:
        return bool(self.model and self.processor and torch)

    def _encode_text(self, query: str) -> np.ndarray | None:
        if not self.available:
            return None
        inputs = self.processor(text=[query], return_tensors="pt", padding=True, truncation=True).to(self.device)
        with torch.no_grad():
            features = self.model.get_text_features(**inputs)
            features = features / features.norm(dim=-1, keepdim=True)
        return features.detach().cpu().numpy().astype("float32")[0]

    def _encode_image(self, path: str) -> np.ndarray | None:
        if not self.available:
            return None
        try:
            with Image.open(path) as image:
                inputs = self.processor(images=image.convert("RGB"), return_tensors="pt").to(self.device)
            with torch.no_grad():
                features = self.model.get_image_features(**inputs)
                features = features / features.norm(dim=-1, keepdim=True)
            return features.detach().cpu().numpy().astype("float32")[0]
        except Exception:
            return None

    def ensure_indexed(self) -> int:
        if not self.available:
            return 0
        created = 0
        with get_db() as conn:
            rows = conn.execute(
                """
                SELECT id, path, sha256
                FROM indexed_files
                WHERE is_image = 1
                """
            ).fetchall()
            for row in rows:
                if not Path(row["path"]).exists():
                    continue
                source_hash = row["sha256"] or row["path"]
                cached = conn.execute(
                    "SELECT id FROM embeddings WHERE file_id = ? AND modality = 'image' AND source_hash = ?",
                    (row["id"], source_hash),
                ).fetchone()
                if cached:
                    continue
                vector = self._encode_image(row["path"])
                if vector is None:
                    continue
                conn.execute("DELETE FROM embeddings WHERE file_id = ? AND modality = 'image'", (row["id"],))
                conn.execute(
                    """
                    INSERT INTO embeddings (file_id, chunk_index, chunk_text, vector, modality, source_hash, created_at)
                    VALUES (?, 0, '', ?, 'image', ?, ?)
                    """,
                    (row["id"], pickle.dumps(vector), source_hash, utc_now()),
                )
                created += 1
        return created

    def _fallback_score(self, query: str, row) -> float:
        terms = [term for term in re.findall(r"[a-z0-9]+", query.lower()) if len(term) > 2]
        haystack = " ".join(
            str(row[key] or "").lower()
            for key in ("name", "category", "ocr_text", "preview", "document_type", "keywords")
        )
        if not terms:
            return 0.0
        hits = sum(1 for term in terms if term in haystack)
        visual_bonus = 0.0
        visual_words = {
            "black", "white", "photo", "image", "dog", "person", "food", "night", "sunset",
            "mountain", "invoice", "screenshot", "passport", "scan", "scanned",
        }
        visual_bonus += sum(0.03 for term in terms if term in visual_words)
        return min(0.98, hits / len(terms) + visual_bonus)

    def search(self, query: str, top_k: int = 5) -> list[dict]:
        query = query.strip()
        if not query:
            return []
        self.ensure_indexed()

        with get_db() as conn:
            rows = conn.execute(
                """
                SELECT f.id, f.name, f.path, f.category, f.preview, f.ocr_text, f.document_type,
                       f.keywords, e.vector
                FROM indexed_files f
                LEFT JOIN embeddings e ON e.file_id = f.id AND e.modality = 'image'
                WHERE f.is_image = 1
                """
            ).fetchall()
        if not rows:
            return []

        query_vec = self._encode_text(query)
        scored = []
        seen_paths = set()
        for row in rows:
            if row["path"] in seen_paths or not Path(row["path"]).is_file():
                continue
            seen_paths.add(row["path"])
            if query_vec is None:
                similarity = self._fallback_score(query, row)
                scored.append((similarity, row, "fallback"))
            elif row["vector"]:
                try:
                    image_vec = pickle.loads(row["vector"]).astype("float32")
                    image_vec = image_vec / (np.linalg.norm(image_vec) + 1e-9)
                    similarity = float(np.dot(image_vec, query_vec))
                    scored.append((similarity, row, "clip"))
                except Exception as e:
                    print("Corrupt image embedding:", e)
                    similarity = self._fallback_score(query, row)
                    scored.append((similarity, row, "fallback"))
            else:
                similarity = self._fallback_score(query, row)
                scored.append((similarity, row, "fallback"))

        if query_vec is not None:
            scored = [item for item in scored if item[0] > self.MIN_SIMILARITY or item[2] == "fallback"]
        scored.sort(key=lambda item: item[0], reverse=True)
        scored = scored[:top_k]

        return [
            {
                "id": row["id"],
                "name": row["name"],
                "path": row["path"],
                "category": row["category"],
                "preview": row["preview"] or row["ocr_text"] or "",
                "document_type": row["document_type"],
                "is_image": True,
                "score": round(max(min(float(similarity), 1.0), 0.0) * 100, 2),
                "similarity": round(float(similarity), 4),
                "engine": "CLIP" if engine == "clip" else "Fallback",
                "thumbnail": f"/api/file-preview/{row['id']}",
            }
            for similarity, row, engine in scored
        ]


image_retriever = ImageRetriever()
