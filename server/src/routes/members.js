// server/src/routes/members.js -- who is in this company, and what they may do

const express = require("express");
const mongoose = require("mongoose");
const Membership = require("../models/Membership");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember, requireAdmin } = require("../middleware/requireOrgMember");

const router = express.Router();
router.use(requireLogin, requireOrgMember);

const ROLES = ["admin", "member"];

// A company must always keep at least one admin, or nobody could manage it
async function isLastAdmin(orgId, membership) {
  if (membership.role !== "admin") return false;
  return (await Membership.countDocuments({ orgId, role: "admin" })) <= 1;
}

// GET /api/members -> everyone in the company (any member may look)
router.get("/", async (req, res) => {
  const rows = await Membership.find({ orgId: req.org.id }).sort({ createdAt: 1 }).populate("userId", "name email");
  res.json(
    rows
      .filter((m) => m.userId)                                 // skip memberships of users that no longer exist
      .map((m) => ({
        userId: m.userId._id,
        name: m.userId.name,
        email: m.userId.email,
        role: m.role,
        joinedAt: m.createdAt,
        isYou: String(m.userId._id) === String(req.user.id),
      }))
  );
});

// PATCH /api/members/:userId   body: { role }   (admins only)
router.patch("/:userId", requireAdmin, async (req, res) => {
  const { role } = req.body;
  if (!mongoose.isValidObjectId(req.params.userId)) return res.status(404).json({ error: "member not found" });
  if (!ROLES.includes(role)) return res.status(400).json({ error: "role must be admin or member" });

  const target = await Membership.findOne({ orgId: req.org.id, userId: req.params.userId });
  if (!target) return res.status(404).json({ error: "member not found" });

  if (role === "member" && (await isLastAdmin(req.org.id, target))) {
    return res.status(409).json({ error: "A company needs at least one admin. Make someone else an admin first." });
  }

  target.role = role;
  await target.save();
  res.json({ userId: target.userId, role: target.role });
});

// DELETE /api/members/:userId -> an admin removes someone, or anyone leaves the company themselves
router.delete("/:userId", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return res.status(404).json({ error: "member not found" });

  const leaving = String(req.params.userId) === String(req.user.id);
  if (!leaving && req.org.role !== "admin") {
    return res.status(403).json({ error: "only an admin can remove other members" });
  }

  const target = await Membership.findOne({ orgId: req.org.id, userId: req.params.userId });
  if (!target) return res.status(404).json({ error: "member not found" });

  if (await isLastAdmin(req.org.id, target)) {
    return res.status(409).json({ error: "A company needs at least one admin. Make someone else an admin first." });
  }

  await target.deleteOne();
  res.status(204).send();
});

module.exports = router;
