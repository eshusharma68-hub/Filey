from __future__ import annotations

import pickle
import re
import hashlib
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

try:
    import faiss
except Exception:  # pragma: no cover
    faiss = None

try:
    from sentence_transformers import SentenceTransformer
except Exception:  # pragma: no cover
    SentenceTransformer = None

from config import CHUNK_SIZE
from database.db import get_db, utc_now
from utils.text import chunk_text


class SemanticRetriever:
    def __init__(self) -> None:
        self.model = None
        if SentenceTransformer:
            try:
                self.model = SentenceTransformer("all-MiniLM-L6-v2", local_files_only=True)
            except TypeError:
                try:
                    self.model = SentenceTransformer("all-MiniLM-L6-v2")
                except Exception:
                    self.model = None
            except Exception:
                self.model = None
        self.vectorizer = None

    def _embed(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 384), dtype="float32")
        if self.model:
            vectors = self.model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
            return np.asarray(vectors, dtype="float32")

        from sklearn.feature_extraction.text import HashingVectorizer

        if self.vectorizer is None:
            self.vectorizer = HashingVectorizer(n_features=384, alternate_sign=False, norm="l2")
        return self.vectorizer.transform(texts).toarray().astype("float32")

    def rebuild(self) -> int:
        with get_db() as conn:
            rows = conn.execute(
                """
                SELECT id, extracted_text, ocr_text, summary, keywords, key_topics, name, category
                FROM indexed_files
                """
            ).fetchall()
            total = 0
            for row in rows:
                source = self._source_text(row)
                source_hash = hashlib.sha1(source.encode("utf-8", errors="ignore")).hexdigest()
                existing = conn.execute(
                    "SELECT COUNT(*) AS count FROM embeddings WHERE file_id = ? AND modality = 'text' AND source_hash = ?",
                    (row["id"], source_hash),
                ).fetchone()
                if existing and existing["count"]:
                    total += int(existing["count"])
                    continue
                conn.execute("DELETE FROM embeddings WHERE file_id = ? AND modality = 'text'", (row["id"],))
                chunks = chunk_text(source, CHUNK_SIZE) or [row["name"]]
                vectors = self._embed(chunks)
                for idx, chunk in enumerate(chunks):
                    conn.execute(
                        """
                        INSERT INTO embeddings (file_id, chunk_index, chunk_text, vector, modality, source_hash, created_at)
                        VALUES (?, ?, ?, ?, 'text', ?, ?)
                        """,
                        (row["id"], idx, chunk, pickle.dumps(vectors[idx]), source_hash, utc_now()),
                    )
                    total += 1
        return total

    def _source_text(self, row) -> str:
        return " ".join(
            str(part or "")
            for part in (
                row["name"],
                row["category"],
                row["extracted_text"],
                row["ocr_text"],
                row["summary"],
                row["keywords"],
                row["key_topics"],
            )
        )

    def _keyword_score(self, query: str, text: str, name: str) -> float:
        terms = [term for term in re.findall(r"[a-z0-9]+", query.lower()) if len(term) > 2]
        if not terms:
            return 0.0
        haystack = f"{name} {text}".lower()
        hits = sum(1 for term in terms if term in haystack)
        direct = hits / len(terms)
        tokens = re.findall(r"[a-z0-9]+", haystack)
        fuzzy = max((SequenceMatcher(None, term, token).ratio() for term in terms for token in tokens), default=0.0)
        return min(1.0, direct * 0.78 + fuzzy * 0.22)

    def search(self, query: str, top_k: int = 5) -> list[dict]:
        query = query.strip()
        if not query:
            return []
        with get_db() as conn:
            rows = conn.execute(
                """
                SELECT e.vector, e.chunk_text, f.id, f.name, f.path, f.category, f.preview,
                       f.summary, f.ocr_text, f.is_image, f.document_type
                FROM embeddings e JOIN indexed_files f ON f.id = e.file_id
                WHERE e.modality = 'text'
                """
            ).fetchall()

        if not rows:
            return self._metadata_fallback(query, top_k)

        rows = [row for row in rows if Path(row["path"]).is_file()]
        if not rows:
            return self._metadata_fallback(query, top_k)

        matrix = np.vstack([pickle.loads(row["vector"]) for row in rows]).astype("float32")
        query_vec = self._embed([query])[0].astype("float32")
        if faiss:
            index = faiss.IndexFlatIP(matrix.shape[1])
            index.add(matrix)
            scores, indices = index.search(query_vec.reshape(1, -1), min(top_k * 3, len(rows)))
            scored = [(float(scores[0][i]), rows[int(idx)]) for i, idx in enumerate(indices[0])]
        else:
            scores = matrix @ query_vec
            order = np.argsort(scores)[::-1][: top_k * 3]
            scored = [(float(scores[idx]), rows[int(idx)]) for idx in order]

        deduped = {}
        for score, row in scored:
            semantic = max(0.0, min(1.0, score))
            keyword = self._keyword_score(query, row["chunk_text"] or "", row["name"])
            blended = (0.78 * semantic) + (0.22 * keyword)
            item = deduped.get(row["path"])
            if not item or blended * 100 > item["score"]:
                preview = row["preview"] or row["ocr_text"] or row["chunk_text"] or ""
                deduped[row["path"]] = {
                    "id": row["id"],
                    "name": row["name"],
                    "path": row["path"],
                    "category": row["category"],
                    "preview": preview,
                    "score": round(blended * 100, 2),
                    "semantic_score": round(semantic * 100, 2),
                    "keyword_score": round(keyword * 100, 2),
                    "is_image": bool(row["is_image"]),
                    "document_type": row["document_type"],
                }
        results = sorted(deduped.values(), key=lambda x: x["score"], reverse=True)[:top_k]
        return results or self._metadata_fallback(query, top_k)

    def _metadata_fallback(self, query: str, top_k: int) -> list[dict]:
        with get_db() as conn:
            rows = conn.execute(
                """
                SELECT id, name, path, category, preview, extracted_text, ocr_text, summary, is_image, document_type
                FROM indexed_files
                """
            ).fetchall()
        scored = []
        for row in rows:
            if not Path(row["path"]).is_file():
                continue
            haystack = " ".join(
                str(row[key] or "") for key in ("name", "category", "preview", "extracted_text", "ocr_text", "summary")
            )
            score = self._keyword_score(query, haystack, row["name"])
            if score > 0:
                scored.append((score, row))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [
            {
                "id": row["id"],
                "name": row["name"],
                "path": row["path"],
                "category": row["category"],
                "preview": row["preview"] or row["ocr_text"] or "",
                "score": round(score * 100, 2),
                "semantic_score": 0,
                "keyword_score": round(score * 100, 2),
                "is_image": bool(row["is_image"]),
                "document_type": row["document_type"],
            }
            for score, row in scored[:top_k]
        ]

    def evaluate(self, cases: list[dict], top_k: int = 5) -> dict:
        reciprocal_ranks = []
        top_hits = {1: 0, 3: 0, top_k: 0}
        details = []
        for case in cases:
            query = case["query"]
            expected = case["expected"].lower()
            results = self.search(query, top_k=top_k)
            rank = 0
            for idx, result in enumerate(results, start=1):
                haystack = f"{result['name']} {result['path']}".lower()
                if expected in haystack:
                    rank = idx
                    break
            reciprocal_ranks.append(1 / rank if rank else 0)
            for k in top_hits:
                if rank and rank <= k:
                    top_hits[k] += 1
            details.append({"query": query, "expected": case["expected"], "rank": rank, "results": results})
        total = max(1, len(cases))
        return {
            "mrr": round(float(np.mean(reciprocal_ranks)) if reciprocal_ranks else 0.0, 4),
            "top_1_accuracy": round(top_hits[1] / total, 4),
            "top_3_accuracy": round(top_hits[3] / total, 4),
            f"top_{top_k}_accuracy": round(top_hits[top_k] / total, 4),
            "cases": details,
        }


semantic_retriever = SemanticRetriever()
