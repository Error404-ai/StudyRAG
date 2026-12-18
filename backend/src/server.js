import express from "express";
import multer from "multer";
import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { extractPages } from "./pdf.js";
import { chunkPages } from "./chunk.js";
import { embedTexts, EMBED_MODEL } from "./embed.js";
import { rateLimit } from "./rateLimit.js";
import askRouter from "./ask.js";

const app = express();
app.set("trust proxy", 1); // Render sits behind a proxy; needed for the real client IP
app.use(express.json());

// CORS: frontend (Vercel) and API (Render) are different origins.
const ALLOWED_ORIGINS = [
  "https://study-rag-psi.vercel.app",
  "http://localhost:5173",
  ...(process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(",").map((o) => o.trim()) : []),
];
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

app.get("/health", (_req, res) => res.json({ ok: true }));

const uploadLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: "Upload limit reached. Try again in an hour." });
const askLimit = rateLimit({ windowMs: 60 * 1000, max: 20, message: "Too many questions. Wait a minute." });

// Upload a PDF -> extract -> chunk -> embed -> store
app.post("/api/documents", uploadLimit, (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "PDF is over 20 MB" });
    if (err) return res.status(400).json({ error: "Upload failed" });
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Attach a PDF as 'file'" });
    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({ error: "Only PDF files are supported" });
    }

    const pages = await extractPages(req.file.buffer);
    if (pages.length === 0) {
      return res.status(422).json({ error: "No extractable text (scanned PDF?)" });
    }

    const chunks = chunkPages(pages);
    const vectors = await embedTexts(chunks.map((c) => c.text), "RETRIEVAL_DOCUMENT");

    const db = await getDb();
    const docId = new ObjectId();
    await db.collection("documents").insertOne({
      _id: docId,
      name: req.file.originalname,
      pageCount: pages.length,
      chunkCount: chunks.length,
      embeddingModel: EMBED_MODEL,
      createdAt: new Date(),
    });
    await db.collection("chunks").insertMany(
      chunks.map((c, i) => ({
        docId,
        page: c.page,
        chunkIndex: c.chunkIndex,
        text: c.text,
        embedding: vectors[i],
      }))
    );

    res.status(201).json({
      docId,
      name: req.file.originalname,
      pages: pages.length,
      chunks: chunks.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ingestion failed" });
  }
});

app.use("/api/ask", askLimit, askRouter);

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`StudyRAG API on :${port}`));