import { createHash } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { extractPages } from "./pdf.js";
import { chunkPages } from "./chunk.js";
import { embedTexts, EMBED_MODEL } from "./embed.js";
import { rateLimit } from "./rateLimit.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }); // 20 MB
const uploadLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: "Upload limit reached. Try again in an hour." });

const toDto = (d) => ({ docId: String(d._id), name: d.name, pages: d.pageCount, chunks: d.chunkCount, createdAt: d.createdAt });
const router = Router();

// GET /api/documents -> the signed-in user's documents, newest first
router.get("/", async (req, res) => {
  try {
    const db = await getDb();
    const docs = await db.collection("documents").find({ userId: req.user.id }).sort({ createdAt: -1 }).toArray();
    res.json(docs.map(toDto));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load documents" });
  }
});

// POST /api/documents -> extract -> chunk -> embed -> store
router.post(
  "/",
  uploadLimit,
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "PDF is over 20 MB" });
      if (err) return res.status(400).json({ error: "Upload failed" });
      next();
    });
  },
  async (req, res) => {
    let docId;
    try {
      if (!req.file) return res.status(400).json({ error: "Attach a PDF as 'file'" });
      // Check the real file signature too: the mimetype header is client-controlled.
      if (req.file.mimetype !== "application/pdf" || req.file.buffer.subarray(0, 5).toString() !== "%PDF-") {
        return res.status(400).json({ error: "Only PDF files are supported" });
      }

      const db = await getDb();
      const hash = createHash("sha256").update(req.file.buffer).digest("hex");
      // Same file uploaded again by the same user: reuse it instead of paying for embeddings twice.
      const existing = await db.collection("documents").findOne({ userId: req.user.id, hash });
      if (existing) return res.status(200).json({ ...toDto(existing), duplicate: true });

      const pages = await extractPages(req.file.buffer);
      if (pages.length === 0) return res.status(422).json({ error: "No extractable text (scanned PDF?)" });

      const chunks = chunkPages(pages);
      const vectors = await embedTexts(chunks.map((c) => c.text), "RETRIEVAL_DOCUMENT");

      docId = new ObjectId();
      const doc = {
        _id: docId,
        userId: req.user.id,
        name: req.file.originalname,
        hash,
        pageCount: pages.length,
        chunkCount: chunks.length,
        embeddingModel: EMBED_MODEL,
        createdAt: new Date(),
      };
      await db.collection("chunks").insertMany(
        chunks.map((c, i) => ({ docId, page: c.page, chunkIndex: c.chunkIndex, text: c.text, embedding: vectors[i] }))
      );
      await db.collection("documents").insertOne(doc);
      res.status(201).json(toDto(doc));
    } catch (err) {
      console.error(err);
      // Do not leave orphaned chunks behind if ingestion failed half way.
      if (docId) await (await getDb()).collection("chunks").deleteMany({ docId }).catch(() => {});
      res.status(500).json({ error: "Ingestion failed" });
    }
  }
);

// DELETE /api/documents/:id -> remove the document and all of its chunks
router.delete("/:id", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid document id" });
  try {
    const db = await getDb();
    const _id = new ObjectId(req.params.id);
    const { deletedCount } = await db.collection("documents").deleteOne({ _id, userId: req.user.id });
    if (!deletedCount) return res.status(404).json({ error: "Document not found" });
    await db.collection("chunks").deleteMany({ docId: _id });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not delete document" });
  }
});

export default router;
