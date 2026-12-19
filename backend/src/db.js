import { MongoClient } from "mongodb";

let client;
let db;

export async function getDb() {
  if (db) return db;
  client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  db = client.db(); // database name comes from the URI
  return db;
}

/** Create the regular (non-vector) indexes the app relies on. Safe to run on every boot. */
export async function ensureIndexes() {
  const d = await getDb();
  await Promise.all([
    d.collection("users").createIndex({ email: 1 }, { unique: true }),
    d.collection("documents").createIndex({ userId: 1, createdAt: -1 }),
    d.collection("documents").createIndex({ userId: 1, hash: 1 }),
    d.collection("chunks").createIndex({ docId: 1 }),
  ]);
}
