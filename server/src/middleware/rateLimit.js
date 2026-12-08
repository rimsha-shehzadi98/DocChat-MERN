// server/src/middleware/rateLimit.js
// A simple limit per logged-in user: at most `max` requests in `windowMs`. Protects your AI quota and bill.
// (It lives in memory, which is fine for one server. With several servers you would keep the counts in Redis.)

function rateLimit({ windowMs, max, message = "Too many requests. Please wait a moment." }) {
  const hits = new Map();                              // user id -> times of their recent requests

  return function limiter(req, res, next) {
    const id = String(req.user?.id || req.ip);
    const now = Date.now();
    const recent = (hits.get(id) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      res.set("Retry-After", String(Math.ceil((windowMs - (now - recent[0])) / 1000)));
      return res.status(429).json({ error: message });
    }
    recent.push(now);
    hits.set(id, recent);
    next();
  };
}

module.exports = rateLimit;
