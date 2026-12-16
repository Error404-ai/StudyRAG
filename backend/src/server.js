import express from "express";
import multer from "multer";
import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { extractPages } from "./pdf.js";
import { chunkPages } from "./chunk.js";
import { embedTexts, EMBED_MODEL } from "./embed.js";
import askRouter from "./ask.js";
import cors from "cors";

const app = express();
app.use(cors({
  origin: [
    "http://localhost:5173",
    "https://study-rag-psi.vercel.app/"
  ]
}));
app.use(express.json());
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

app.get("/health", (_req, res) => res.json({ ok: true }));

// Day 1: upload a PDF -> extract -> chunk -> embed -> store
app.post("/api/documents", upload.single("file"), async (req, res) => {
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

app.use("/api/ask", askRouter);

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`StudyRAG API on :${port}`));
