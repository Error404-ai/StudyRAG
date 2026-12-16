# StudyRAG

**Upload your notes, ask questions, get answers with page citations.**
A Retrieval-Augmented Generation (RAG) app that answers only from your own documents and says so when it can't find the answer.

**Live demo:** [ADD_LIVE_URL](ADD_LIVE_URL) &nbsp;|&nbsp; **Demo video:** ADD_GIF_OR_VIDEO_LINK

![StudyRAG demo](docs/demo.gif)

---

## Features

- **Upload PDFs** and index them automatically (page-aware text extraction, chunking, embeddings).
- **Ask questions in natural language** and get **streamed answers** (Server-Sent Events) as they are generated.
- **Page citations on every answer.** Click a citation to see the exact source chunk the answer came from.
- **"Not in your documents" fallback.** If nothing relevant is retrieved, the app skips the LLM instead of guessing.
- **Prompt-injection defence.** Retrieved text is treated as untrusted data and the model is instructed never to follow instructions found inside it.
- **Measured retrieval quality.** An evaluation script reports top-k accuracy and helps pick the relevance threshold (see [Evaluation](#evaluation)).
- <!-- Keep the next two lines only if you built them; delete otherwise -->
- **JWT authentication** so each user only sees their own documents.
- **Per-user rate limiting** to protect the LLM budget and the API.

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
        Q[User question] --> F[Embed question<br/>RETRIEVAL_QUERY]
        F --> G[Vector search<br/>top-k chunks]
        E --> G
        G --> H{Score above<br/>MIN_SCORE?}
        H -- No --> I["Not in your documents"]
        H -- Yes --> J[Prompt with context<br/>+ safety rules]
        J --> K[Gemini streams answer]
        K --> L[React UI with<br/>clickable citations]
    end
```

1. **Ingestion.** Text is extracted page by page so every chunk keeps its page number. Pages are split into overlapping chunks (about 500 tokens, 200 characters of overlap) so a sentence on a boundary can still be retrieved. Chunks are embedded and stored with their metadata in MongoDB Atlas.
2. **Retrieval.** The question is embedded with the query task type and matched against stored chunks with Atlas `$vectorSearch` (cosine similarity).
3. **Generation.** The top chunks are placed in a delimited `<context>` block. Gemini answers using only that context and cites page numbers, and the answer is streamed to the browser.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript |
| Backend | Node.js, Express |
| Database / vector store | MongoDB Atlas + Atlas Vector Search |
| LLM and embeddings | Google Gemini API |
| PDF parsing | pdfjs-dist |
| Streaming | Server-Sent Events |
| Deployment | Render (API), Vercel (frontend) |

## Design decisions

- **Page-by-page extraction.** Citations need page numbers, so each page is chunked separately and keeps its page metadata.
- **Different embedding task types for documents and queries.** Documents use `RETRIEVAL_DOCUMENT` and questions use `RETRIEVAL_QUERY`, which improves matching quality.
- **Relevance threshold instead of always answering.** Below `MIN_SCORE` the LLM is never called. This reduces hallucinated answers and saves cost. The threshold was chosen from the evaluation below, not guessed.
- **Retrieved text is untrusted.** Uploaded documents can contain hostile instructions, so context is delimited and the system prompt tells the model to ignore any instructions inside it.
- **Streaming over SSE.** The first event sends the sources, then tokens arrive as they are generated, so the user sees an answer start immediately.
- **Atlas Vector Search.** Reuses the database already needed for application data, so there is no separate vector database to run.

## Evaluation

Retrieval quality is measured with a small labelled set: each question lists the page(s) where the answer actually is, plus a few questions that are **not** in the document.

```bash
node --env-file=.env scripts/eval.js <docId> scripts/eval.json
```

| Metric | Result |
|---|---|
| Questions (answerable / not in document) | ADD_N / ADD_M |
| Top-1 retrieval accuracy | ADD_%  |
| Top-3 retrieval accuracy | ADD_%  |
| Chosen `MIN_SCORE` | ADD_VALUE |
| Unanswerable questions correctly rejected | ADD_% |

<!-- Optional but valuable: show a before/after of a tuning change, e.g.
| Chunk size / overlap | k | Top-3 accuracy |
|---|---|---|
| 2000 / 200 | 3 | ADD_% |
| 1000 / 150 | 5 | ADD_% | -->

**Limitations.** The eval measures retrieval (did the right page come back), not the quality of the final written answer. Scanned PDFs without a text layer are not supported yet.

## API

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/documents` | Upload a PDF (`multipart/form-data`, field `file`). Returns `docId`, page count and chunk count. |
| `POST` | `/api/ask` | Body: `{ "question": string, "docId"?: string }`. Streams SSE events: `sources`, `token`, `done`. |
| `GET` | `/health` | Health check. |

Example:

```bash
curl -N -X POST http://localhost:4000/api/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a partial unique index?"}'
```

## Run locally

**Prerequisites:** Node.js 20+, a [Gemini API key](https://aistudio.google.com/apikey), and a MongoDB Atlas cluster.

```bash
git clone ADD_REPO_URL
cd studyrag

# Backend
cd backend            # adjust to your folder name
npm install
cp .env.example .env  # fill in the values below
npm run dev

# Frontend (new terminal)
cd frontend           # adjust to your folder name
npm install
npm run dev
```

**Atlas vector index.** In Atlas, open Search & Vector Search, create an index on the `chunks` collection, name it `vector_index`, and use the JSON editor:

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
| `MIN_SCORE` | Minimum similarity (0 to 1) for a chunk to count as relevant |
| `PORT` | API port (default 4000) |

## Roadmap

- Support scanned PDFs with OCR
- Hybrid search (vector + keyword) and re-ranking
- "Generate a quiz from these notes" feature
- Evaluate answer quality, not only retrieval

## Author

**Tanisha Bhatt** | [GitHub](https://github.com/Error404-ai) | [LinkedIn](ADD_LINKEDIN_URL)