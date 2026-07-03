# Attachment-Driven Implementation Notes

This project was revised against the provided research papers, screenshots, evaluation report, UI references, methodology, and architecture notes.

## UI Design

- Dark local-dashboard layout with neon purple/pink accents, glass panels, file grid, chat assistant, and recent operations panel.
- UI supports the screenshot workflows: local index filtering, document/image mode switching, confidence display, attached file results, and operation history.
- Actual image previews are served through `/api/file-preview/<file_id>` instead of showing only generic placeholders.

## Folder Structure

- The backend follows a modular-monolith structure similar to the Sortify reference: `routes`, `classifier`, `retrieval`, `rag`, `image_search`, `database`, and `utils`.
- SQLite is used for local privacy and structured ACID metadata storage.

## ML Pipeline

- Scan folders recursively.
- Extract text from PDF/DOCX/TXT/code-like text files.
- Fuse filename and content for classification.
- Train a TF-IDF word/character feature model with a lightweight MLP classifier.
- Persist classifier state under `backend/models/`.

## Retrieval Architecture

- Chunk documents into 500-character windows with overlap.
- Generate normalized SentenceTransformer embeddings when available.
- Use FAISS inner-product search when available, with a hashing-vector fallback for local operation without model downloads.
- Blend semantic similarity with keyword evidence to support both contextual and precise queries.
- RAG retrieves top chunks, builds a source-grounded context prompt, and calls local Ollama when running.

## Image Retrieval

- Uses CLIP when local model files/dependencies are available.
- Normalizes image and text features before cosine scoring.
- Provides a deterministic visual-term fallback for offline/no-download use.

## Evaluation Metrics

- Static chart generator creates classification, confusion matrix, and retrieval Top-K charts.
- Runtime `/api/evaluate-retrieval` computes MRR and Top-K accuracy from query/expected-file cases.
- Classifier metrics are exposed through `/api/classifier-metrics`.

## System Workflow

```text
Connect folder
  -> recursive scan
  -> text extraction and image detection
  -> classification
  -> SQLite metadata write
  -> chunk and embed documents
  -> semantic/keyword/image retrieval
  -> local RAG answer and history logging
  -> optional folder organization by predicted category
```
