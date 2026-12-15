CREATE TABLE document_types (
  id       INTEGER PRIMARY KEY,
  code     TEXT NOT NULL UNIQUE,
  name_vi  TEXT NOT NULL,
  name_en  TEXT NOT NULL,
  folder   TEXT NOT NULL UNIQUE    -- Vietnamese, lowercase, no diacritics, hyphen-separated
           CHECK (folder <> '' AND folder NOT GLOB '*[^a-z0-9-]*'
                  AND folder NOT GLOB '-*' AND folder NOT GLOB '*-' AND folder NOT GLOB '*--*'),
  color    TEXT NOT NULL           -- '#RRGGBB'
);

CREATE TABLE documents (
  id              INTEGER PRIMARY KEY,
  type_id         INTEGER NOT NULL REFERENCES document_types(id),
  doc_number      TEXT NOT NULL,
  issued_date     TEXT NOT NULL,   -- ISO 'YYYY-MM-DD'
  effective_date  TEXT,
  issuing_body    TEXT NOT NULL,
  signer          TEXT,
  summary         TEXT NOT NULL,
  file_name       TEXT NOT NULL,
  file_path       TEXT NOT NULL,   -- relative to storage/
  sha256          TEXT NOT NULL UNIQUE,
  page_count      INTEGER,
  index_status    TEXT NOT NULL DEFAULT 'pending'
                  CHECK (index_status IN ('pending','done','failed','need_ocr')),
  index_error     TEXT,
  needs_metadata  INTEGER NOT NULL DEFAULT 0,   -- 1 for files found by rescan
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (type_id, doc_number)
);
CREATE INDEX idx_documents_issued ON documents (issued_date DESC);
CREATE INDEX idx_documents_body ON documents (issuing_body);

-- Derived data: can always be rebuilt from the PDFs.
CREATE TABLE sections (
  id           INTEGER PRIMARY KEY,
  document_id  INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('article','page','preamble')),
  label        TEXT NOT NULL DEFAULT '',   -- 'Điều 123'; empty for pages
  heading      TEXT NOT NULL DEFAULT '',   -- the Article title line
  page_start   INTEGER NOT NULL,
  page_end     INTEGER NOT NULL,
  ordinal      INTEGER NOT NULL,
  text         TEXT NOT NULL
);
CREATE INDEX idx_sections_document ON sections (document_id, ordinal);
