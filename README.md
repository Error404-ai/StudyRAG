# StudyRAG

**Upload your notes, ask questions, get answers with page citations.**
A Retrieval-Augmented Generation (RAG) app that answers only from your own documents and says so when it can't find the answer.

**Live demo:** [https://study-rag-psi.vercel.app/](https://study-rag-psi.vercel.app/)

---

## Features

- **Accounts.** Email and password sign-up with bcrypt-hashed passwords and JWT sessions. Every document belongs to one user, and the API checks ownership on every request.
- **Upload PDFs** and index them automatically (page-aware text extraction, chunking, embeddings). Re-uploading the same file reuses the existing index instead of paying for embeddings twice.
- **Multiple documents.** Keep a library, tick which documents to search, and delete any of them (its vectors are removed too).
- **Ask questions in natural language** and get **streamed answers** (Server-Sent Events), rendered as Markdown. A stop button cancels generation.
- **Follow-up questions.** Recent chat turns are sent along, and a follow-up like "explain that more" is rewritten into a standalone search query before retrieval. The UI shows what was actually searched for.
- **Page citations on every answer.** Click a citation to see the exact source chunk and its similarity score.
- **Quiz mode.** Generate multiple-choice questions from your notes (random sections, or focused on a topic). Output is schema-constrained JSON and validated server-side before it reaches the UI.
- **"Not in your documents" fallback.** If nothing relevant is retrieved, the app skips the LLM instead of guessing.
- **Prompt-injection defence.** Retrieved text is treated as untrusted data and the model is instructed never to follow instructions found inside it.
- **Per-user rate limiting** on questions, uploads and quizzes, plus IP-based limiting on login attempts.
- **Resilience.** Transient Gemini errors (429/5xx) are retried with exponential backoff, and failed ingestions clean up after themselves.
- **Measured retrieval quality.** An evaluation script reports top-k accuracy and MRR and suggests the relevance threshold (see [Evaluation](#evaluation)).

## How it works

```mermaid
flowchart LR
    subgraph Ingestion
        A[PDF upload] --> B[Extract text per page]
        B --> C[Chunk with overlap]
        C --> D[Embed chunks<br/>Gemini, RETRIEVAL_DOCUMENT]
        D --> E[(MongoDB Atlas<br/>Vector Search)]
    end
    subgraph Question answering
        Q[User question + history] --> R[Rewrite follow-up<br/>as standalone query]
        R --> F[Embed query<br/>RETRIEVAL_QUERY]
        F --> G[Vector search<br/>top-k chunks,<br/>only the user's documents]
        E --> G
        G --> H{Score above<br/>MIN_SCORE?}
        H -- No --> I["Not in your documents"]
        H -- Yes --> J[Prompt with context<br/>+ safety rules]
        J --> K[Gemini streams answer]
        K --> L[React UI with<br/>clickable citations]
    end
```

1. **Ingestion.** Text is extracted page by page so every chunk keeps its page number. Pages are split into overlapping chunks (about 500 tokens, 200 characters of overlap) so a sentence on a boundary can still be retrieved. Chunks are embedded and stored with their metadata in MongoDB Atlas.
2. **Retrieval.** The question is embedded with the query task type and matched against stored chunks with Atlas `$vectorSearch` (cosine similarity), filtered to documents the signed-in user owns.
3. **Generation.** The top chunks are placed in a delimited `<context>` block. Gemini answers using only that context and cites page numbers, and the answer is streamed to the browser.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express |
| Auth | JWT, bcryptjs |
| Database / vector store | MongoDB Atlas + Atlas Vector Search |
| LLM and embeddings | Google Gemini API |
| PDF parsing | pdfjs-dist |
| Streaming | Server-Sent Events |
| Tests | Node's built-in test runner |
| Deployment | Render (API), Vercel (frontend) |

## Design decisions

- **Page-by-page extraction.** Citations need page numbers, so each page is chunked separately and keeps its page metadata.
- **Different embedding task types for documents and queries.** Documents use `RETRIEVAL_DOCUMENT` and questions use `RETRIEVAL_QUERY`, which improves matching quality.
- **Relevance threshold instead of always answering.** Below `MIN_SCORE` the LLM is never called. This reduces hallucinated answers and saves cost. The threshold is chosen from the evaluation below, not guessed.
- **Retrieved text is untrusted.** Uploaded documents can contain hostile instructions, so context is delimited and the system prompt tells the model to ignore any instructions inside it.
- **Ownership is enforced on the server.** The vector index only filters on `docId`, so the API first resolves which document ids the user owns and rejects anything else with a 404. A user can never search someone else's chunks, even by guessing an id.
- **Query rewriting only when needed.** The extra LLM call to condense a follow-up runs only when there is chat history, and falls back to the original question if it fails.
- **Streaming over SSE.** The first events send the sources, then tokens arrive as they are generated, so the user sees an answer start immediately. The final event carries retrieval and first-token latency.
- **Atlas Vector Search.** Reuses the database already needed for application data, so there is no separate vector database to run.
- **Model output is validated.** Quiz JSON is checked (4 distinct options, valid answer index, real page number) before being returned.

## Evaluation

Retrieval quality is measured with a small labelled set: each question lists the page(s) where the answer actually is, plus a few questions that are **not** in the document.

```bash
cd backend
npm run eval -- <docId> scripts/eval.json --write-readme
```

The script prints top-1 / top-3 accuracy, MRR, a `MIN_SCORE` sweep, and rewrites the table below.

<!-- eval:start -->
Run the command above against your own document to generate the results table.
<!-- eval:end -->

**Limitations.** The eval measures retrieval (did the right page come back), not the quality of the final written answer. Scanned PDFs without a text layer are not supported yet.

## API

All routes except `/health` and `/api/auth/*` need an `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | `{ email, password }` (8 to 72 characters). Returns `token` and `user`. |
| `POST` | `/api/auth/login` | `{ email, password }`. Returns `token` and `user`. |
| `GET` | `/api/auth/me` | The signed-in user. |
| `GET` | `/api/documents` | List your documents. |
| `POST` | `/api/documents` | Upload a PDF (`multipart/form-data`, field `file`). Returns `docId`, name, page count and chunk count. |
| `DELETE` | `/api/documents/:id` | Delete a document and its chunks. |
| `POST` | `/api/ask` | Body: `{ question, docIds?, history? }`. Streams SSE events: `query` (optional), `sources`, `token`, `done`. |
| `POST` | `/api/quiz` | Body: `{ docIds?, topic?, count? }` (3 to 10 questions). Returns `{ questions }`. |
| `GET` | `/health` | Health check. |

Example:

```bash
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"your-password"}' | jq -r .token)

curl -N -X POST http://localhost:4000/api/ask \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"question":"What is a partial unique index?"}'
```

## Run locally

**Prerequisites:** Node.js 20+, a [Gemini API key](https://aistudio.google.com/apikey), and a MongoDB Atlas cluster.

```bash
git clone https://github.com/Error404-ai/StudyRAG.git
cd StudyRAG

# Backend
cd backend
npm install
cp .env.example .env  # fill in the values below
npm run dev
npm test              # unit tests

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

**Atlas vector index.** In Atlas, open Search & Vector Search, create an index on the `chunks` collection, name it `vector_index`, and use the JSON editor (the same JSON is in `backend/atlas-vector-index.json`):

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "docId" }
  ]
}
```

**Environment variables**

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Gemini API key |
| `GEMINI_MODEL` | Gemini model used for answers (optional, has a default) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret for signing login tokens (16+ characters, required) |
| `JWT_TTL` | Login lifetime, default `7d` |
| `MIN_SCORE` | Minimum similarity (0 to 1) for a chunk to count as relevant |
| `FRONTEND_ORIGIN` | Extra allowed CORS origins, comma-separated (optional) |
| `PORT` | API port (default 4000) |

The frontend reads `VITE_API_URL` (defaults to `http://localhost:4000`).

## Roadmap

- Support scanned PDFs with OCR
- Hybrid search (vector + keyword) and re-ranking
- Evaluate answer quality (faithfulness), not only retrieval
- Refresh tokens and email verification
- Persist chat history per document

## Author

**Tanisha Bhatt** | [GitHub](https://github.com/Error404-ai)
