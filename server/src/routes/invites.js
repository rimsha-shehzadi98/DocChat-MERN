// server/src/routes/invites.js -- ADMIN side: create, list and cancel invitations

const express = require("express");
const mongoose = require("mongoose");
const Invite = require("../models/Invite");
const User = require("../models/User");
const Membership = require("../models/Membership");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember, requireAdmin } = require("../middleware/requireOrgMember");
const rateLimit = require("../middleware/rateLimit");
const { generateToken, expiryFromNow, isEmail } = require("../services/invites");

const router = express.Router();
router.use(requireLogin, requireOrgMember, requireAdmin);

const MAX_PENDING = 50;
const createLimit = rateLimit({ windowMs: 60 * 60_000, max: 30, message: "Too many invitations created. Please try again later." });

const pendingFilter = (orgId) => ({ orgId, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } });

// GET /api/invites -> invitations still waiting to be accepted (never includes the secret link)
router.get("/", async (req, res) => {
  const invites = await Invite.find(pendingFilter(req.org.id)).sort({ createdAt: -1 }).select("email role expiresAt createdAt");
  res.json(invites);
});

// POST /api/invites   body: { email, role }  -> a private link, shown ONCE
router.post("/", createLimit, async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const role = req.body.role === "admin" ? "admin" : "member";

  if (!isEmail(email)) return res.status(400).json({ error: "enter a valid email address" });

  // Already in the company?
  const existingUser = await User.findOne({ email }).select("_id");
  if (existingUser && (await Membership.exists({ orgId: req.org.id, userId: existingUser._id }))) {
    return res.status(409).json({ error: "that person is already a member" });
  }

  if ((await Invite.countDocuments(pendingFilter(req.org.id))) >= MAX_PENDING) {
    return res.status(409).json({ error: `too many pending invitations (max ${MAX_PENDING}). Cancel some first.` });
  }

  // A new invitation for the same email replaces the old one, so only the newest link works
  await Invite.updateMany({ ...pendingFilter(req.org.id), email }, { revokedAt: new Date() });

  const { token, tokenHash } = generateToken();
  const invite = await Invite.create({
    orgId: req.org.id,
    email,
    role,
    tokenHash,
    invitedBy: req.user.id,
    expiresAt: expiryFromNow(),
  });

  const base = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  res.status(201).json({
    id: invite._id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    link: `${base}/invite/${token}`,          // the secret exists only here: we keep just its hash
  });
});

// DELETE /api/invites/:id -> cancel it
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "invitation not found" });
  const cancelled = await Invite.findOneAndUpdate(
    { _id: req.params.id, ...pendingFilter(req.org.id) },
    { revokedAt: new Date() }
  );
  if (!cancelled) return res.status(404).json({ error: "invitation not found" });
  res.status(204).send();
});

module.exports = router;
