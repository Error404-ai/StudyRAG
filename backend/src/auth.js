import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { rateLimit } from "./rateLimit.js";

const TOKEN_TTL = process.env.JWT_TTL || "7d";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET must be set (16+ characters)");
  return s;
}

/** Call once at boot so a missing secret fails fast instead of on the first login. */
export const assertAuthConfig = () => void secret();

export function validateCredentials({ email, password }) {
  if (typeof email !== "string" || !EMAIL_RE.test(email.trim()) || email.length > 254) return "Enter a valid email";
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    return "Password must be 8 to 72 characters"; // bcrypt ignores bytes past 72
  }
  return null;
}

const sign = (user) => jwt.sign({ sub: String(user._id), email: user.email }, secret(), { expiresIn: TOKEN_TTL });
const publicUser = (user) => ({ id: String(user._id), email: user.email });

/** Express middleware: requires "Authorization: Bearer <jwt>" and sets req.user. */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Sign in to continue" });
  try {
    const payload = jwt.verify(token, secret());
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    res.status(401).json({ error: "Session expired. Sign in again." });
  }
}

const router = Router();
// Slow down password guessing: 10 attempts per 15 minutes per IP.
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many attempts. Try again in a few minutes.",
  keyFn: (req) => req.ip,
});

router.post("/register", authLimit, async (req, res) => {
  const problem = validateCredentials(req.body ?? {});
  if (problem) return res.status(400).json({ error: problem });
  const email = req.body.email.trim().toLowerCase();
  try {
    const db = await getDb();
    const user = { _id: new ObjectId(), email, passwordHash: await bcrypt.hash(req.body.password, 12), createdAt: new Date() };
    await db.collection("users").insertOne(user); // unique index on email rejects duplicates
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ error: "An account with this email already exists" });
    console.error(err);
    res.status(500).json({ error: "Could not create account" });
  }
});

router.post("/login", authLimit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Enter your email and password" });
  }
  try {
    const db = await getDb();
    const user = await db.collection("users").findOne({ email: email.trim().toLowerCase() });
    // Same message for unknown email and wrong password so accounts cannot be enumerated.
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return res.status(401).json({ error: "Incorrect email or password" });
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not sign in" });
  }
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

export default router;
