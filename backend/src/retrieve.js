import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { embedTexts } from "./embed.js";

/**
 * Embed the question and find the closest chunks in Atlas.
 * Atlas cosine scores are normalised to 0..1 (higher = closer).
 * docIds must already be checked for ownership by the caller.
 */
export async function retrieve(question, { docIds = [], k = 4 } = {}) {
  const [queryVector] = await embedTexts([question], "RETRIEVAL_QUERY");
  const db = await getDb();

  const stage = {
    index: "vector_index",
    path: "embedding",
    queryVector,
    numCandidates: Math.max(100, k * 25),
    limit: k,
  };
  if (docIds.length) stage.filter = { docId: { $in: docIds.map((id) => new ObjectId(id)) } };

  return db
    .collection("chunks")
    .aggregate([
      { $vectorSearch: stage },
      { $project: { _id: 0, docId: 1, page: 1, text: 1, score: { $meta: "vectorSearchScore" } } },
    ])
    .toArray();
}
