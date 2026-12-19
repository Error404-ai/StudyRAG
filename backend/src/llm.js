import { GoogleGenAI } from "@google/genai";
import { withRetry } from "./retry.js";

export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
export const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

const MAX_HISTORY_TURNS = 6;
const MAX_TURN_CHARS = 2000;

/**
 * Clean chat history sent by the client: only user/assistant roles, trimmed,
 * last few turns, and it must start with a user message.
 * @returns {{role: "user" | "assistant", text: string}[]}
 */
export function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const clean = history
    .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string" && h.text.trim())
    .map((h) => ({ role: h.role, text: h.text.trim().slice(0, MAX_TURN_CHARS) }))
    .slice(-MAX_HISTORY_TURNS);
  while (clean.length && clean[0].role !== "user") clean.shift();
  return clean;
}

/**
 * Turn a follow-up like "explain that more" into a standalone search query using the chat history.
 * Falls back to the original question if the rewrite fails.
 */
export async function condenseQuestion(question, history) {
  if (history.length === 0) return question;
  const transcript = history.map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.text}`).join("\n");
  try {
    const res = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL,
        contents: `Conversation so far:\n${transcript}\n\nFollow-up question: ${question}\n\nRewrite the follow-up as one standalone search query that makes sense without the conversation. Keep the original meaning, add no new facts. Reply with the query only.`,
        config: { temperature: 0, maxOutputTokens: 120 },
      })
    );
    const rewritten = res.text?.trim().replace(/^["']|["']$/g, "");
    return rewritten && rewritten.length <= 500 ? rewritten : question;
  } catch (err) {
    console.error("condenseQuestion failed, using original question:", err.message);
    return question;
  }
}
