from __future__ import annotations

import json

import requests

from database.db import get_db, utc_now
from image_search.clip_search import image_retriever
from retrieval.semantic import semantic_retriever


def ask_ollama(prompt: str, model: str = "llama3.1") -> str | None:
    try:
        response = requests.post(
            "http://localhost:11434/api/generate",
            json={"model": model, "prompt": prompt, "stream": False},
            timeout=30,
        )
        if response.ok:
            return response.json().get("response", "").strip()
    except requests.RequestException:
        return None
    return None


def chat(query: str) -> dict:
    image_intent = any(token in query.lower() for token in ["image", "photo", "picture", "screenshot", "black and white", "sunset", "mountain", "dog", "person"])
    sources = image_retriever.search(query, top_k=4) if image_intent else semantic_retriever.search(query, top_k=4)
    for source in sources:
        source["confidence"] = source.get("score", 0)
        source["preview_link"] = f"/api/file-preview/{source['id']}"
    context = "\n\n".join(f"{s['name']}: {s['preview']}" for s in sources)
    prompt = (
        "You are Filey, a local file assistant. Answer only from the provided context. "
        "If context is thin, say what was found and what is uncertain.\n\n"
        f"Context:\n{context}\n\nQuestion: {query}\nAnswer:"
    )
    answer = ask_ollama(prompt)
    if not answer:
        if sources:
            names = ", ".join(source["name"] for source in sources)
            answer = f"I found relevant local files: {names}. The strongest match has {sources[0]['score']}% confidence."
        else:
            answer = "I could not find a relevant local document yet. Scan a folder first, then try the question again."

    with get_db() as conn:
        conn.execute(
            "INSERT INTO chat_history (role, message, sources, created_at) VALUES (?, ?, ?, ?)",
            ("user", query, "[]", utc_now()),
        )
        conn.execute(
            "INSERT INTO chat_history (role, message, sources, created_at) VALUES (?, ?, ?, ?)",
            ("assistant", answer, json.dumps(sources), utc_now()),
        )
    return {"answer": answer, "sources": sources, "confidence": sources[0]["score"] if sources else 0}
