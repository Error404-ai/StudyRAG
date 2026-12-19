import express from "express";
import cors from "cors";
import { ensureIndexes } from "./db.js";
import { rateLimit } from "./rateLimit.js";
import authRouter, { requireAuth, assertAuthConfig } from "./auth.js";
import documentsRouter from "./documents.js";
import askRouter from "./ask.js";
import quizRouter from "./quiz.js";

assertAuthConfig(); // fail fast if JWT_SECRET is missing

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // Render sits behind a proxy; needed for the real client IP
app.use(express.json({ limit: "100kb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

// CORS: frontend (Vercel) and API (Render) are different origins.
const ALLOWED_ORIGINS = [
  "https://study-rag-psi.vercel.app",
  "http://localhost:5173",
  ...(process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(",").map((o) => o.trim()) : []),
];
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || ALLOWED_ORIGINS.includes(origin)),
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/health", (_req, res) => res.json({ ok: true }));

const askLimit = rateLimit({ windowMs: 60 * 1000, max: 20, message: "Too many questions. Wait a minute." });
const quizLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 15, message: "Quiz limit reached. Try again later." });

app.use("/api/auth", authRouter);
// Everything below needs a signed-in user, so the rate limits are per user, not per IP.
app.use("/api/documents", requireAuth, documentsRouter);
app.use("/api/ask", requireAuth, askLimit, askRouter);
app.use("/api/quiz", requireAuth, quizLimit, quizRouter);

// Malformed JSON bodies etc. -> clean JSON error instead of an HTML stack trace.
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

const port = process.env.PORT || 4000;
await ensureIndexes();
app.listen(port, () => console.log(`StudyRAG API on :${port}`));
