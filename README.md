# StudyRAG — Day 1: ingestion

Upload a PDF -> extract text per page -> chunk -> embed (Gemini) -> store in MongoDB Atlas.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` and `MONGODB_URI`.
3. In Atlas: Search & Vector Search -> Create index on the `chunks` collection (JSON editor),
   name it `vector_index`, paste `atlas-vector-index.json`.
4. `npm run dev`

## Try it
curl -F "file=@notes.pdf" http://localhost:4000/api/documents

## Tests
npm run test:chunk

## Day 2: ask questions
curl -N -X POST http://localhost:4000/api/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a partial unique index?"}'

Streams Server-Sent Events: `sources` (retrieved chunks with page + score), then `token` events, then `done`.
