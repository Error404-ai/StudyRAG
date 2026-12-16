import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 768; // must match numDimensions in atlas-vector-index.json
const BATCH_SIZE = 50;

/**
 * Embed many texts. taskType tells the model whether the text is a document
 * being stored or a question being searched with.
 * @param {string[]} texts
 * @param {"RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY"} taskType
 * @returns {Promise<number[][]>}
 */
export async function embedTexts(texts, taskType = "RETRIEVAL_DOCUMENT") {
  const vectors = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const res = await ai.models.embedContent({
      model: EMBED_MODEL,
      contents: batch,
      config: { taskType, outputDimensionality: EMBED_DIMS },
    });
    vectors.push(...res.embeddings.map((e) => e.values));
  }
  return vectors;
}
