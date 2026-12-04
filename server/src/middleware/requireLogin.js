// server/src/middleware/requireLogin.js
// Runs before a route. Lets the request through only if it carries a valid token.

const jwt = require("jsonwebtoken");

function requireLogin(req, res, next) {
  // The browser sends:  Authorization: Bearer <token>
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "login required" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET); // throws if fake or expired
    req.user = { id: payload.id };                             // later routes read req.user
    next();
  } catch {
    return res.status(401).json({ error: "invalid or expired token" });
  }
}

module.exports = requireLogin;
