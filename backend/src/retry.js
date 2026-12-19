// Retry transient Gemini / network failures (429, 5xx, dropped connections) with exponential backoff.
const TRANSIENT = /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed|ECONNRESET|ETIMEDOUT/i;

export function isTransient(err) {
  const status = err?.status ?? err?.code;
  if ([429, 500, 502, 503, 504].includes(Number(status))) return true;
  return TRANSIENT.test(String(err?.message ?? err));
}

export async function withRetry(fn, { tries = 4, baseMs = 600 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransient(err) || attempt === tries - 1) break;
      const delay = baseMs * 2 ** attempt + Math.random() * 200;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}
