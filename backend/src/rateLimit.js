// Tiny in-memory limiter (per IP). Fine for one Render instance; use Redis if you scale out.
export function rateLimit({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetAt }
  setInterval(() => {
    const now = Date.now();
    for (const [ip, h] of hits) if (h.resetAt <= now) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    let h = hits.get(req.ip);
    if (!h || h.resetAt <= now) {
      h = { count: 0, resetAt: now + windowMs };
      hits.set(req.ip, h);
    }
    h.count++;
    if (h.count > max) {
      res.setHeader("Retry-After", Math.ceil((h.resetAt - now) / 1000));
      return res.status(429).json({ error: message ?? "Too many requests. Try again shortly." });
    }
    next();
  };
}