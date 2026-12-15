import assert from "node:assert/strict";
import { chunkText, chunkPages } from "./chunk.js";

// short text stays as one chunk
assert.equal(chunkText("Hello world.").length, 1);

// long text is split, nothing exceeds the size, and consecutive chunks overlap
const long = Array.from({ length: 400 }, (_, i) => `Sentence number ${i}.`).join(" ");
const chunks = chunkText(long, { size: 500, overlap: 100 });
assert.ok(chunks.length > 5);
assert.ok(chunks.every((c) => c.length <= 500));
for (let i = 1; i < chunks.length; i++) {
  const tail = chunks[i - 1].slice(-40);
  assert.ok(chunks[i].includes(tail.slice(-20)), `chunk ${i} should overlap chunk ${i - 1}`);
}

// page metadata is preserved
const recs = chunkPages([{ page: 3, text: "Alpha. Beta." }]);
assert.deepEqual(recs, [{ page: 3, chunkIndex: 0, text: "Alpha. Beta." }]);

console.log("chunk tests passed");
