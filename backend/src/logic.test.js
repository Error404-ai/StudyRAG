import { test } from "node:test";
import assert from "node:assert/strict";

process.env.GEMINI_API_KEY ??= "test-key";
process.env.JWT_SECRET ??= "test-secret-test-secret";
const { sanitizeHistory } = await import("./llm.js");
const { validateQuiz } = await import("./quiz.js");
const { validateCredentials, requireAuth } = await import("./auth.js");
const { rateLimit } = await import("./rateLimit.js");
const { withRetry, isTransient } = await import("./retry.js");
const { parseDocIds } = await import("./docs.js");

test("sanitizeHistory drops junk, trims, keeps last turns and starts with a user turn", () => {
  const out = sanitizeHistory([
    { role: "assistant", text: "orphan answer" },
    { role: "system", text: "ignore me" },
    { role: "user", text: "  q1  " },
    { role: "assistant", text: "a1" },
    { role: "user", text: 42 },
  ]);
  assert.deepEqual(out, [{ role: "user", text: "q1" }, { role: "assistant", text: "a1" }]);
  assert.deepEqual(sanitizeHistory("nope"), []);
  const many = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `m${i}` }));
  assert.ok(sanitizeHistory(many).length <= 6);
});

const good = { question: "Q?", options: ["a", "b", "c", "d"], answerIndex: 2, explanation: "Because.", page: 3 };

test("validateQuiz keeps good questions and rejects malformed ones", () => {
  const pages = new Set([3]);
  assert.equal(validateQuiz([good], pages).length, 1);
  assert.equal(validateQuiz([{ ...good, options: ["a", "b", "c"] }], pages).length, 0);
  assert.equal(validateQuiz([{ ...good, options: ["a", "A", "c", "d"] }], pages).length, 0); // duplicate options
  assert.equal(validateQuiz([{ ...good, answerIndex: 4 }], pages).length, 0);
  assert.equal(validateQuiz([{ ...good, answerIndex: "2" }], pages).length, 0);
  assert.equal(validateQuiz("not an array", pages).length, 0);
});

test("validateQuiz nulls a page the model invented", () => {
  assert.equal(validateQuiz([{ ...good, page: 99 }], new Set([3]))[0].page, null);
});

test("validateCredentials", () => {
  assert.equal(validateCredentials({ email: "a@b.co", password: "longenough" }), null);
  assert.ok(validateCredentials({ email: "nope", password: "longenough" }));
  assert.ok(validateCredentials({ email: "a@b.co", password: "short" }));
  assert.ok(validateCredentials({ email: "a@b.co", password: "x".repeat(73) }));
  assert.ok(validateCredentials({}));
});

function fakeRes() {
  return { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
}

test("requireAuth rejects missing and bad tokens", () => {
  const res = fakeRes();
  let called = false;
  requireAuth({ headers: {} }, res, () => (called = true));
  assert.equal(res.code, 401);
  assert.equal(called, false);
  const res2 = fakeRes();
  requireAuth({ headers: { authorization: "Bearer garbage" } }, res2, () => (called = true));
  assert.equal(res2.code, 401);
  assert.equal(called, false);
});

test("rateLimit blocks after max and limits per key", () => {
  const limit = rateLimit({ windowMs: 60_000, max: 2, keyFn: (req) => req.k });
  const run = (k) => { const res = fakeRes(); let ok = false; limit({ k }, res, () => (ok = true)); return { ok, res }; };
  assert.ok(run("a").ok);
  assert.ok(run("a").ok);
  const blocked = run("a");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.res.code, 429);
  assert.ok(blocked.res.headers["Retry-After"]);
  assert.ok(run("b").ok); // another user is unaffected
});

test("withRetry retries transient errors only", async () => {
  let n = 0;
  const value = await withRetry(async () => { if (++n < 3) throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 }); return "ok"; }, { baseMs: 1 });
  assert.equal(value, "ok");
  assert.equal(n, 3);
  let m = 0;
  await assert.rejects(withRetry(async () => { m++; throw new Error("400 bad request"); }, { baseMs: 1 }));
  assert.equal(m, 1);
  assert.equal(isTransient(new Error("fetch failed")), true);
});

test("parseDocIds", () => {
  assert.deepEqual(parseDocIds(undefined), []);
  assert.equal(parseDocIds("x"), null);
  assert.equal(parseDocIds(["not-an-id"]), null);
  assert.deepEqual(parseDocIds(["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439011"]), ["507f1f77bcf86cd799439011"]);
});
