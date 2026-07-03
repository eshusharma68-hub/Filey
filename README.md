# Filey - Agentic AI for Intelligent File Organization and Retrieval

Filey is a fully local file organization and semantic retrieval app. It scans folders, extracts text, classifies files, organizes them into category folders, searches documents semantically, retrieves images through CLIP when available, and answers questions with an Ollama-backed RAG flow.

## Stack

- Frontend: React, Vite, TailwindCSS, Framer Motion, lucide-react
- Backend: Python Flask, Flask-CORS, SQLite
- AI: scikit-learn, SentenceTransformers, FAISS, PyTorch, Transformers CLIP, LangChain-ready structure, Ollama support

## Project Structure

```text
Filey/
  backend/
    app.py
    routes/
    classifier/
    retrieval/
    rag/
    image_search/
    database/
    utils/
    models/
    uploads/
    sample_data/
  frontend/
    src/
      components/
      pages/
      api/
      styles/
  evaluation/
```

## Methodology Implemented From The References

Filey follows the modular-monolith workflow from the attached Sortify/document-processing references:

```text
folder scan -> text extraction -> filename/content classification -> chunking
-> embedding/indexing -> hybrid retrieval -> RAG answer -> operation history
```

Classification uses filename plus extracted text fusion with TF-IDF word and character features. A lightweight MLP classifier is trained from `backend/sample_data/training_samples.csv` and persisted in `backend/models/classifier.pkl`; strong domain keywords are retained as deterministic signals for ambiguous personal files.

Document retrieval uses 500-character chunks with overlap, dense embeddings from `all-MiniLM-L6-v2` when available, FAISS inner-product search when available, and a local hashing-vector fallback. Ranking blends semantic similarity with keyword evidence so exact queries like `inner join` and natural-language queries both work.

Image retrieval uses CLIP when the local model is available. Text and image features are L2-normalized before cosine scoring, matching the evaluation report's confidence-stability requirement. A filename/visual-term heuristic keeps image search usable without model downloads.

The RAG flow retrieves top chunks, builds a context prompt, and sends it to local Ollama at `localhost:11434`. When Ollama is unavailable, Filey still returns source-grounded retrieval results.

## Backend Setup

```bash
cd Filey/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

The API runs at `http://127.0.0.1:5001`.

Required APIs:

- `POST /api/scan` with `{ "folder": "/path/to/folder" }`
- `POST /api/organize` with `{ "folder": "/path/to/folder" }`
- `POST /api/search` with `{ "query": "find DBMS practical using inner join" }`
- `POST /api/image-search` with `{ "query": "find image of a night sky" }`
- `POST /api/chat` with `{ "query": "which SQL practical used inner join?" }`
- `GET /api/history`
- `GET /api/files`
- `GET /api/file-preview/<file_id>`
- `POST /api/train-classifier`
- `GET /api/classifier-metrics`
- `POST /api/evaluate-retrieval`

## Frontend Setup

```bash
cd Filey/frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Ollama RAG

Install and start Ollama locally, then pull a model:

```bash
ollama pull llama3.1
ollama serve
```

If Ollama is not running, Filey still returns retrieval-based answers from local document matches.

## Example Data

Use the included sample folder:

```bash
curl -X POST http://127.0.0.1:5001/api/scan \
  -H "Content-Type: application/json" \
  -d '{"folder":"./sample_data"}'
```

Then ask:

```text
which sql practical was it that used inner join
```

## Evaluation Charts

Generate classifier and retrieval metric charts:

```bash
cd Filey
python3 evaluation/evaluate.py
```

Charts are saved in `Filey/evaluation/`.

Runtime retrieval metrics can be computed after scanning sample data:

```bash
curl -X POST http://127.0.0.1:5001/api/evaluate-retrieval \
  -H "Content-Type: application/json" \
  -d '{"top_k":5}'
```

Classifier metrics from the persisted model:

```bash
curl http://127.0.0.1:5001/api/classifier-metrics
```

## Privacy Notes

Filey runs locally. It does not call cloud APIs. The only network dependency at runtime is optional local Ollama at `localhost:11434`.
