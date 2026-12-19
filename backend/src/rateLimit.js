// Tiny in-memory fixed-window limiter. Fine for one Render instance; use Redis if you scale out.
// keyFn picks who is being limited: the logged-in user when there is one, otherwise the IP.
export function rateLimit({ windowMs, max, message, keyFn = (req) => req.user?.id ?? req.ip }) {
  const hits = new Map(); // key -> { count, resetAt }
  setInterval(() => {
    const now = Date.now();
    for (const [key, h] of hits) if (h.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = keyFn(req);
    let h = hits.get(key);
    if (!h || h.resetAt <= now) {
      h = { count: 0, resetAt: now + windowMs };
      hits.set(key, h);
    }
    h.count++;
    if (h.count > max) {
      res.setHeader("Retry-After", Math.ceil((h.resetAt - now) / 1000));
      return res.status(429).json({ error: message ?? "Too many requests. Try again shortly." });
    }
    next();
  };
}
