# AI Customer Support Gateway

> A **Retrieval-Augmented Generation (RAG) support chat backend** built with **NestJS**, **pgvector**, **BullMQ**, and **Redis** — with a **Mock LLM/embedding provider** so the whole thing runs and is fully demoable with zero API cost and zero API key.

This project answers a simple question: *what does it actually take to put an LLM chatbot into production, not just a notebook?* The answer is retrieval, queues, caching, rate limiting, cost control, streaming, and observability — this repo implements all of it.

Once the app is running:

- **Demo UI (for recruiters):** [http://localhost:3002/](http://localhost:3002/) — start a session, ingest a doc, chat with streaming answers
- **Swagger:** [http://localhost:3002/api/docs](http://localhost:3002/api/docs)

`conversationId` is just the session UUID returned by `POST /conversations`. The demo UI creates it for you when you click **Start chat session** — you do not need to pass it manually.

---

## How it works

1. **Ingest** a document → `POST /documents` — content is chunked and embedded asynchronously via BullMQ
2. **Create** a conversation → `POST /conversations`
3. **Ask** a question → `POST /conversations/:id/messages` (REST, full response) or connect to the `/chat` WebSocket namespace (real-time token streaming)

## Key patterns demonstrated

- **pgvector** cosine similarity search (HNSW index)
- **BullMQ** async embedding pipeline with retry + dead-letter queue (`GET /documents/failed-jobs`)
- **Redis** response + embedding cache (same question answered in ~3ms on cache hit)
- **Rate limiting** (Redis, per-user per-minute) + **token/cost budget** (pre-flight, before any LLM call)
- **WebSocket streaming** — connect to `ws://localhost:3002/chat`, emit `sendMessage`, receive `token` events then `done`
- **Mock LLM/embedding** providers — everything works without an OpenAI API key (`LLM_PROVIDER=mock`)

---

## What it does

A client ingests knowledge-base documents (FAQ pages, policy docs, etc). Each document is chunked and embedded asynchronously via a BullMQ pipeline, then stored in Postgres using **pgvector**. When a user asks a question — over REST or WebSocket — the gateway:

1. Rate-limits and budget-checks the request **before spending a single token**
2. Embeds the query and retrieves the most relevant chunks (cosine similarity search)
3. Builds an augmented prompt (system + retrieved context + recent history + question)
4. Streams the LLM's answer back **token-by-token**, exactly like the ChatGPT UX
5. Persists the conversation, updates the user's daily token/cost usage, and records analytics counters directly in Redis

```
Client (REST or WebSocket)
        │
        ▼
 Rate limiter (Redis)  ──▶ 429 if flooding
        │
        ▼
 Token/cost budget check (Postgres) ──▶ 429 if over daily budget
        │
        ▼
 Response cache (Redis) ──▶ cache hit? return immediately, skip everything below
        │
        ▼
 Embed query (OpenAI or Mock, cached in Redis)
        │
        ▼
 pgvector similarity search  ──▶ top-K relevant chunks
        │
        ▼
 Build prompt (system + context + history + question)
        │
        ▼
 Stream completion (OpenAI or Mock) ──▶ token-by-token to client
        │
        ▼
 Persist message + usage (Postgres) ──▶ analytics counters (Redis)
```

Document ingestion runs on a separate, fully decoupled path:

```
POST /documents ──▶ split into chunks ──▶ one BullMQ job per chunk
                                                │
                                                ▼
                                    EmbeddingProcessor (worker)
                                    retries 3x, exponential backoff
                                                │
                                    exhausted retries? ──▶ failed_jobs table
                                                │           (application-level DLQ,
                                                │            GET /documents/failed-jobs)
                                                ▼
                                    document_chunks (pgvector)
```

---

## Why it's built this way (talking points for interviews)

| Concern | Where | Why it matters |
|---|---|---|
| **Zero-cost demo mode** | `LlmModule`, `MockLlmProvider`, `MockEmbeddingProvider` | Strategy pattern: the same RAG pipeline runs against a deterministic mock (`LLM_PROVIDER=mock`, default) or real OpenAI (`LLM_PROVIDER=openai`) with **no code change** — just a DI token swap. Anyone cloning this repo can run it end-to-end without an API key. |
| **Pre-flight cost control** | `SendMessageUseCase`, `TokenUsageSnapshot` | Requests are rejected **before** calling the LLM if a conservative token/cost estimate would blow the user's daily budget — you don't pay for a request just to reject it after the fact. |
| **Independent rate limiting** | `RateLimiterService` (Redis, fixed window) | Deliberately separate from budget checks: this stops request *flooding* (buggy retry loops), budget stops *spend*. Two different failure modes, two different guards. |
| **Response + embedding caching** | `ResponseCacheService` (Redis) | Identical questions (common in FAQ-style bots) skip the entire retrieval + generation pipeline. Embeddings are cached independently so repeated queries don't re-pay for the embedding call either. |
| **Per-chunk async embedding with retry + DLQ** | `EmbeddingQueueService`, `EmbeddingProcessor`, `FailedJobListener` | Each chunk is its own BullMQ job (attempts: 3, exponential backoff) — a transient failure on chunk #7 of a 50-chunk document doesn't require redoing chunks #1–6. Jobs that exhaust retries are persisted to `failed_jobs`, an application-level Dead Letter Queue, inspectable via `GET /documents/failed-jobs`. |
| **Analytics counters in Redis** | `AnalyticsService` | The hot path writes analytics (token count, latency, cache hits, conversation count) directly to Redis pipelines after each request — no broker needed. `GET /analytics/summary` reads these counters cheaply. Keeping analytics in Redis avoids the operational weight of a message broker for what is fundamentally a counter aggregation task. |
| **pgvector similarity search** | `document-chunk.postgres.repository.ts` | Cosine distance via the native `<=>` operator, HNSW index. (Note: intentionally **not** IVFFlat — see the comment in `db/migrations/001_init.sql` for why an IVFFlat index built on an empty table silently drops valid matches, a real gotcha this project ran into and fixed.) |
| **Streaming over WebSocket** | `ChatGateway` (`/chat` namespace) | Tokens are pushed to the client as the provider generates them (`token` events), followed by a `done` event with final usage metadata — the same UX pattern as ChatGPT's API. |
| **Correlation IDs + structured errors** | `CorrelationIdMiddleware`, `GlobalExceptionFilter` | Every response carries `x-correlation-id`; rate-limit/budget errors return structured `429`s with machine-readable `error` codes and remaining-quota info instead of a generic error string. |
| **Health checks** | `HealthController` | Liveness (`/health`) vs readiness (`/health/ready`, checks Postgres + Redis) — ready for a Kubernetes-style deployment. |
| **Clean Architecture / DDD** | `domain/` → `application/` → `infrastructure/` → `presentation/` | Use-cases depend only on repository/provider **interfaces** (`domain/*/repositories`, `application/ports`); concrete Postgres/Redis/OpenAI implementations are swapped in via NestJS DI tokens. This is what makes the mock-vs-real provider switch (and the unit tests below) possible without touching business logic. |

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | NestJS 10, TypeScript |
| Vector store | PostgreSQL 16 + pgvector (HNSW index, cosine distance) |
| Cache / rate limiting / budgeting / analytics | Redis (ioredis) |
| Async jobs | BullMQ (Redis-backed), retry + backoff + DLQ |
| Real-time | WebSocket (Socket.IO) — token-by-token streaming |
| LLM / embeddings | OpenAI SDK (`gpt-4o-mini`, `text-embedding-3-small`) **or** built-in zero-cost mock providers |
| Tokenization | `gpt-tokenizer` (accurate token counts for budget pre-flight checks) |
| API docs | Swagger / OpenAPI (`/api/docs`) |
| Testing | Jest — domain, infrastructure, and use-case unit tests (mocked ports) |
| Containerization | Docker, Docker Compose |

---

## Getting started

### Option A — One command, fully mocked (recommended first run)

```bash
cp .env.example .env
docker compose up -d postgres redis   # infra only
npm install
npm run start:dev
```

The Postgres container automatically applies `db/migrations/001_init.sql` (pgvector extension + schema) on first boot via `docker-entrypoint-initdb.d`. With `LLM_PROVIDER=mock` (the default) you need **no API key** — the mock LLM/embedding providers are deterministic and free, so the entire RAG pipeline (retrieval, streaming, caching, budgeting) is exercisable out of the box.

> **Infra footprint:** just Postgres + Redis. No Kafka, no Zookeeper, no extra message broker. Analytics are aggregated directly into Redis counters in the same pipeline as the request.

### Option B — Everything in Docker

```bash
docker compose up -d --build
```

### Try it out

```bash
# 1) Ingest a document — chunked + embedded asynchronously via BullMQ
curl -X POST http://localhost:3002/documents \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Refund Policy",
    "content": "Our refund policy allows customers to request a full refund within 30 days of purchase. Refunds are processed within 5-7 business days back to the original payment method."
  }'
# → { "id": "...", "status": "pending", ... }

# 2) Poll until it's ready (usually a few hundred ms with the mock embedder)
curl http://localhost:3002/documents/<id>

# 3) Create a conversation
curl -X POST http://localhost:3002/conversations \
  -H "Content-Type: application/json" \
  -d '{"userId": "demo-user"}'
# → { "id": "<conversationId>", ... }

# 4) Ask a question (REST — buffers the stream, returns the full answer)
curl -X POST http://localhost:3002/conversations/<conversationId>/messages \
  -H "Content-Type: application/json" \
  -d '{"content": "How do I get a refund?"}'

# 5) Or watch it stream token-by-token over WebSocket
node examples/chat-client.js <conversationId> "How do I get a refund?"

# 6) Check usage / cost so far
curl http://localhost:3002/usage/demo-user

# 7) Check aggregated analytics (event-driven read model via Kafka → Redis)
curl http://localhost:3002/analytics/summary

# 8) Inspect the embedding DLQ (jobs that exhausted retries)
curl http://localhost:3002/documents/failed-jobs
```

Demo UI: `http://localhost:3002/`  
Swagger: `http://localhost:3002/api/docs`

### Switching to a real LLM

```bash
# .env
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

No other code or config changes needed — `LlmModule` swaps the DI-bound `LLM_PROVIDER`/`EMBEDDING_PROVIDER` tokens from the mock implementations to `OpenAiLlmProvider`/`OpenAiEmbeddingProvider`.

### Running tests

```bash
npm test          # unit tests: domain value objects, chunker, mock embedding provider, RAG use-case (mocked ports)
npm run test:cov  # with coverage
```

---

## Project structure (Clean Architecture)

```
src/
├── domain/            entities, value objects, repository interfaces — no framework, no I/O
├── application/       use-cases (RAG pipeline, ingestion, usage) + ports (LLM/embedding interfaces)
├── infrastructure/     concrete adapters: Postgres/pgvector, Redis, BullMQ, Kafka, OpenAI + mocks
├── presentation/       REST controllers, DTOs, WebSocket gateway
├── modules/            NestJS wiring (feature modules → app.module.ts)
└── common/             correlation-id middleware, global exception filter
```

---

## Design notes / known trade-offs (things I'd raise proactively in an interview)

- **Best-effort document completion tracking**: `EmbeddingProcessor` marks a document `ready` when the *last-indexed* chunk finishes, which is fine for a demo but races if two workers finish out of order. A production version would track a per-document counter in Redis/Postgres instead.
- **Fixed-window rate limiting**: simpler than a sliding window / token bucket, at the cost of allowing a burst at window boundaries. Swapping in a Redis Lua-script sliding window is a natural next step.
- **Cache invalidation**: the answer cache is keyed only by the question text (not by which documents exist), so re-ingesting an updated document won't invalidate previously cached answers until the TTL expires. Acceptable for a demo; a real system would key on a KB version/hash.
- **HNSW over IVFFlat**: documented in `db/migrations/001_init.sql` — IVFFlat's clustering is computed at index-creation time, so building it before any data exists (as a fresh migration does) produces degenerate clusters that silently drop valid nearest-neighbour matches. This was actually hit and fixed while building this project.
