-- ─────────────────────────────────────────────────────────────────────────────
--  AI Support Gateway — initial schema
--  Loaded automatically by docker-entrypoint-initdb.d on first Postgres boot.
--  Run manually against an existing DB with: npm run migrate
-- ─────────────────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Knowledge base documents ingested for RAG.
CREATE TABLE IF NOT EXISTS documents (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title       TEXT NOT NULL,
  source      TEXT,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  chunk_count INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chunked + embedded document content. 1536 = OpenAI text-embedding-3-small dim.
CREATE TABLE IF NOT EXISTS document_chunks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index  INT NOT NULL,
  content      TEXT NOT NULL,
  embedding    vector(1536),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Approximate nearest-neighbour index for cosine similarity search.
-- HNSW (not IVFFlat) on purpose: IVFFlat clusters are built from whatever
-- data exists *at index-creation time* — building it on an empty table (as
-- we do here, before any documents are ingested) produces degenerate
-- clusters and silently drops valid nearest-neighbour matches until you
-- REINDEX after loading a representative amount of data. HNSW has no such
-- cold-start problem, so it's the safer default for a table that starts empty.
CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS conversations (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    TEXT NOT NULL,
  channel    TEXT NOT NULL DEFAULT 'websocket',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id     UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role                TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content             TEXT NOT NULL,
  tokens_used          INT NOT NULL DEFAULT 0,
  retrieved_chunk_ids UUID[] NOT NULL DEFAULT '{}',
  latency_ms          INT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON messages(conversation_id);

-- Per-user, per-day token/cost usage — backs the token-budget guard.
CREATE TABLE IF NOT EXISTS token_usage (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    TEXT NOT NULL,
  usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
  tokens_used INT NOT NULL DEFAULT 0,
  cost_usd   NUMERIC(10, 6) NOT NULL DEFAULT 0,
  UNIQUE (user_id, usage_date)
);

-- Jobs that exhausted BullMQ retries — our application-level Dead Letter Queue,
-- inspectable via GET /documents/failed-jobs. Conceptually similar to the
-- Kafka DLQ pattern in the (fully separate, no runtime dependency)
-- nestjs-kafka-pipeline project, just adapted for a BullMQ/Redis queue.
CREATE TABLE IF NOT EXISTS failed_jobs (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  queue_name TEXT NOT NULL,
  job_id     TEXT NOT NULL,
  payload    JSONB NOT NULL,
  error      TEXT NOT NULL,
  attempts   INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
