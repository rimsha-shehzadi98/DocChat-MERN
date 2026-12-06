// server/src/routes/orgs.js -- create a company, list my companies

const express = require("express");
const Org = require("../models/Org");
const Membership = require("../models/Membership");
const requireLogin = require("../middleware/requireLogin");

const router = express.Router();

// POST /api/orgs   body: { name }   -> creates the org; the creator becomes its admin
router.post("/", requireLogin, async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: "name is required" });
  }

  const org = await Org.create({ name, createdBy: req.user.id });
  await Membership.create({ userId: req.user.id, orgId: org._id, role: "admin" });

  res.status(201).json({ id: org._id, name: org.name, role: "admin" });
});

// GET /api/orgs  -> every org the logged-in user belongs to, with their role in each
router.get("/", requireLogin, async (req, res) => {
  const memberships = await Membership.find({ userId: req.user.id }).populate("orgId", "name");
  res.json(
    memberships
      .filter((m) => m.orgId)               // skip memberships whose org no longer exists
      .map((m) => ({ id: m.orgId._id, name: m.orgId.name, role: m.role }))
  );
});

module.exports = router;
