// server/src/middleware/requireOrgMember.js
// Runs AFTER requireLogin. Answers: "is this logged-in user really a member of the org they asked for?"
//
// The browser says which org it wants to work in (header: X-Org-Id), but we NEVER trust that
// on its own. We look in the database for a Membership. If it isn't there, the request stops here.

const mongoose = require("mongoose");
const Membership = require("../models/Membership");

async function requireOrgMember(req, res, next) {
  const orgId = req.headers["x-org-id"];

  if (!orgId || !mongoose.isValidObjectId(orgId)) {
    return res.status(400).json({ error: "X-Org-Id header with a valid organization id is required" });
  }

  const membership = await Membership.findOne({ userId: req.user.id, orgId });
  if (!membership) {
    return res.status(403).json({ error: "you are not a member of this organization" });
  }

  // From here on, routes read req.org.id. It has been verified against the database.
  req.org = { id: membership.orgId, role: membership.role };
  next();
}

// Use after requireOrgMember for actions only admins may do
function requireAdmin(req, res, next) {
  if (req.org.role !== "admin") {
    return res.status(403).json({ error: "admin role required" });
  }
  next();
}

module.exports = { requireOrgMember, requireAdmin };
