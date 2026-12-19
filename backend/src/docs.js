import { ObjectId } from "mongodb";
import { getDb } from "./db.js";

/**
 * Resolve which documents a request may search. Only documents owned by the user qualify.
 * - requested empty/undefined -> all of the user's documents
 * - requested ids -> must all belong to the user, otherwise returns null (caller answers 404)
 * @returns {Promise<{ids: string[], names: Map<string, string>} | null>}
 */
export async function resolveOwnedDocs(userId, requested) {
  const db = await getDb();
  const filter = { userId };
  if (requested?.length) filter._id = { $in: requested.map((id) => new ObjectId(id)) };
  const docs = await db.collection("documents").find(filter, { projection: { name: 1 } }).toArray();
  if (requested?.length && docs.length !== new Set(requested).size) return null;
  return { ids: docs.map((d) => String(d._id)), names: new Map(docs.map((d) => [String(d._id), d.name])) };
}

/** Validate an optional array of docId strings from a request body. Returns the cleaned array or null if invalid. */
export function parseDocIds(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) return null;
  if (!value.every((id) => typeof id === "string" && ObjectId.isValid(id))) return null;
  return [...new Set(value)];
}
