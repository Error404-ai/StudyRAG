// Usage: npm run eval -- <docId> [eval.json] [--write-readme]
// Measures retrieval quality for StudyRAG, suggests a MIN_SCORE, and can write the results table into README.md.
import fs from "node:fs";
import { retrieve } from "../src/retrieve.js";

const args = process.argv.slice(2);
const writeReadme = args.includes("--write-readme");
const [docId, file = "scripts/eval.json"] = args.filter((a) => !a.startsWith("--"));
if (!docId) {
  console.error("Usage: npm run eval -- <docId> [eval.json] [--write-readme]");
  process.exit(1);
}

const cases = JSON.parse(fs.readFileSync(file, "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const answerable = []; // { question, hit1, hit3, rr, topScore }
const unanswerable = []; // { question, topScore }

for (const c of cases) {
  const hits = await retrieve(c.question, { docIds: [docId], k: 3 });
  const topScore = hits[0]?.score ?? 0;

  if (c.pages?.length) {
    const retrieved = hits.map((h) => h.page);
    const firstRank = retrieved.findIndex((p) => c.pages.includes(p)); // -1 if missed
    const hit1 = firstRank === 0;
    const hit3 = firstRank !== -1;
    answerable.push({ question: c.question, hit1, hit3, rr: hit3 ? 1 / (firstRank + 1) : 0, topScore });
    console.log(`${hit3 ? "HIT " : "MISS"} top=${topScore.toFixed(3)}  p${retrieved.join(",")} (want p${c.pages.join(",")})  ${c.question}`);
  } else {
    unanswerable.push({ question: c.question, topScore });
    console.log(`N/A  top=${topScore.toFixed(3)}  (not in docs)  ${c.question}`);
  }
  await sleep(300); // be gentle with free-tier rate limits
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "n/a");
const top1 = answerable.filter((a) => a.hit1).length;
const top3 = answerable.filter((a) => a.hit3).length;
const mrr = answerable.length ? answerable.reduce((s, a) => s + a.rr, 0) / answerable.length : 0;

console.log("\n=== Retrieval accuracy (answerable questions) ===");
console.log(`Top-1: ${top1}/${answerable.length} (${pct(top1, answerable.length)})`);
console.log(`Top-3: ${top3}/${answerable.length} (${pct(top3, answerable.length)})`);
console.log(`MRR@3: ${mrr.toFixed(3)}`);

// Sweep thresholds and pick the one with the best balance (F1 of "answerable kept" and "unanswerable rejected").
console.log("\n=== MIN_SCORE sweep ===");
console.log("threshold | answerable kept | unanswerable rejected");
let best = { t: 0.5, f1: -1, kept: 0, rejected: 0 };
for (let t = 0.5; t <= 0.851; t += 0.05) {
  const kept = answerable.filter((a) => a.topScore >= t).length / (answerable.length || 1);
  const rejected = unanswerable.filter((u) => u.topScore < t).length / (unanswerable.length || 1);
  const f1 = kept + rejected === 0 ? 0 : (2 * kept * rejected) / (kept + rejected);
  if (f1 > best.f1) best = { t, f1, kept, rejected };
  console.log(`${t.toFixed(2)}      | ${pct(kept, 1).padEnd(15)} | ${pct(rejected, 1)}`);
}
console.log(`\nSuggested MIN_SCORE: ${best.t.toFixed(2)}`);

const table = [
  "| Metric | Result |",
  "|---|---|",
  `| Questions (answerable / not in document) | ${answerable.length} / ${unanswerable.length} |`,
  `| Top-1 retrieval accuracy | ${pct(top1, answerable.length)} |`,
  `| Top-3 retrieval accuracy | ${pct(top3, answerable.length)} |`,
  `| MRR@3 | ${mrr.toFixed(3)} |`,
  `| Suggested \`MIN_SCORE\` | ${best.t.toFixed(2)} |`,
  `| Unanswerable questions rejected at that threshold | ${pct(best.rejected, 1)} |`,
].join("\n");

if (writeReadme) {
  const readmePath = new URL("../../README.md", import.meta.url);
  const readme = fs.readFileSync(readmePath, "utf8");
  const re = /<!-- eval:start -->[\s\S]*?<!-- eval:end -->/;
  if (!re.test(readme)) {
    console.error("README.md has no <!-- eval:start --> / <!-- eval:end --> markers.");
    process.exit(1);
  }
  fs.writeFileSync(readmePath, readme.replace(re, `<!-- eval:start -->\n${table}\n<!-- eval:end -->`));
  console.log("\nREADME.md evaluation table updated.");
} else {
  console.log(`\nREADME-ready table (or re-run with --write-readme):\n\n${table}`);
}
process.exit(0);
