// server/src/routes/auth.js -- register, login, and "who am I"

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const requireLogin = require("../middleware/requireLogin");

const router = express.Router();

// Make a signed token that says "this is user <id>", valid for 7 days
function makeToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// POST /api/auth/register   body: { name, email, password }
router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: "name, email and password are required" });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "password must be at least 8 characters" });
  }

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) {
    return res.status(409).json({ error: "email already registered" });
  }

  const passwordHash = await bcrypt.hash(password, 10);   // 10 = how slow/strong the hash is
  const user = await User.create({ name, email, passwordHash });

  res.status(201).json({
    token: makeToken(user),
    user: { id: user._id, name: user.name, email: user.email },
  });
});

// POST /api/auth/login   body: { email, password }
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));

  // Same message for "no such email" and "wrong password", so attackers learn nothing
  if (!ok) {
    return res.status(401).json({ error: "wrong email or password" });
  }

  res.json({
    token: makeToken(user),
    user: { id: user._id, name: user.name, email: user.email },
  });
});

// GET /api/auth/me   -- protected: needs a valid token
router.get("/me", requireLogin, async (req, res) => {
  const user = await User.findById(req.user.id).select("-passwordHash");
  if (!user) {
    return res.status(401).json({ error: "user no longer exists" });
  }
  res.json(user);
});

module.exports = router;
