CREATE TABLE IF NOT EXISTS indexed_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    extension TEXT,
    size INTEGER DEFAULT 0,
    mime_type TEXT,
    category TEXT,
    extracted_text TEXT,
    ocr_text TEXT,
    preview TEXT,
    is_image INTEGER DEFAULT 0,
    sha256 TEXT,
    summary TEXT,
    key_topics TEXT,
    keywords TEXT,
    document_type TEXT,
    metadata_json TEXT,
    indexed_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS embeddings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL,
    chunk_index INTEGER DEFAULT 0,
    chunk_text TEXT,
    vector BLOB,
    modality TEXT NOT NULL DEFAULT 'text',
    source_hash TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(file_id) REFERENCES indexed_files(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS operations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    action TEXT NOT NULL,
    category TEXT,
    details TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    message TEXT NOT NULL,
    sources TEXT,
    created_at TEXT NOT NULL
);
