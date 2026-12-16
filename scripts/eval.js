// Usage: node --env-file=.env scripts/eval.js <docId> [eval.json]
// Measures retrieval quality for StudyRAG and suggests a MIN_SCORE.
import fs from "node:fs";
import { retrieve } from "../src/retrieve.js";

const [docId, file = "scripts/eval.json"] = process.argv.slice(2);
if (!docId) {
  console.error("Usage: node --env-file=.env scripts/eval.js <docId> [eval.json]");
  process.exit(1);
}

const cases = JSON.parse(fs.readFileSync(file, "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const answerable = [];   // { question, hit1, hit3, topScore }
const unanswerable = []; // { question, topScore }

for (const c of cases) {
  const hits = await retrieve(c.question, { docId, k: 3 });
  const topScore = hits[0]?.score ?? 0;

  if (c.pages?.length) {
    const pagesRetrieved = hits.map((h) => h.page);
    const hit1 = c.pages.includes(pagesRetrieved[0]);
    const hit3 = pagesRetrieved.some((p) => c.pages.includes(p));
    answerable.push({ question: c.question, hit1, hit3, topScore });
    console.log(`${hit3 ? "HIT " : "MISS"} top=${topScore.toFixed(3)}  p${pagesRetrieved.join(",")} (want p${c.pages.join(",")})  ${c.question}`);
  } else {
    unanswerable.push({ question: c.question, topScore });
    console.log(`N/A  top=${topScore.toFixed(3)}  (not in docs)  ${c.question}`);
  }
  await sleep(300); // be gentle with free-tier rate limits
}

const pct = (n, d) => (d ? `${((100 * n) / d).toFixed(0)}%` : "n/a");
const top1 = answerable.filter((a) => a.hit1).length;
const top3 = answerable.filter((a) => a.hit3).length;

console.log("\n=== Retrieval accuracy (answerable questions) ===");
console.log(`Top-1: ${top1}/${answerable.length} (${pct(top1, answerable.length)})`);
console.log(`Top-3: ${top3}/${answerable.length} (${pct(top3, answerable.length)})`);

console.log("\n=== MIN_SCORE sweep ===");
console.log("threshold | answerable kept | unanswerable rejected");
for (let t = 0.5; t <= 0.851; t += 0.05) {
  const kept = answerable.filter((a) => a.topScore >= t).length;
  const rejected = unanswerable.filter((u) => u.topScore < t).length;
  console.log(`${t.toFixed(2)}      | ${pct(kept, answerable.length).padEnd(15)} | ${pct(rejected, unanswerable.length)}`);
}
console.log("\nPick the threshold that keeps most answerable questions while rejecting most unanswerable ones.");