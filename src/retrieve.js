import { ObjectId } from "mongodb";
import { getDb } from "./db.js";
import { embedTexts } from "./embed.js";

/**
 * Embed the question and find the closest chunks in Atlas.
 * Atlas cosine scores are normalised to 0..1 (higher = closer).
 */
export async function retrieve(question, { docId, k = 4 } = {}) {
  const [queryVector] = await embedTexts([question], "RETRIEVAL_QUERY");
  const db = await getDb();

  const stage = {
    index: "vector_index",
    path: "embedding",
    queryVector,
    numCandidates: 100,
    limit: k,
  };
  if (docId) stage.filter = { docId: new ObjectId(docId) };

  return db
    .collection("chunks")
    .aggregate([
      { $vectorSearch: stage },
      {
        $project: {
          _id: 0,
          docId: 1,
          page: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ])
    .toArray();
}
