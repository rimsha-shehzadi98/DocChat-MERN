// server/src/routes/invitations.js -- INVITED PERSON side: look at an invitation, accept it
// The secret in the link is the key. Nothing else is needed to look at it, but accepting needs a login.

const express = require("express");
const Invite = require("../models/Invite");
const Org = require("../models/Org");
const User = require("../models/User");
const Membership = require("../models/Membership");
const requireLogin = require("../middleware/requireLogin");
const rateLimit = require("../middleware/rateLimit");
const { hashToken, inviteState, STATE_MESSAGES } = require("../services/invites");

const router = express.Router();

// Stops someone from guessing links by brute force (counted per IP address because no login is needed to look)
const lookupLimit = rateLimit({ windowMs: 60_000, max: 30, message: "Too many attempts. Please wait a minute." });

async function findInvite(token) {
  return Invite.findOne({ tokenHash: hashToken(String(token)) });
}

// GET /api/invitations/:token -> what is this invitation? (so the page can say "Join Acme as member")
router.get("/:token", lookupLimit, async (req, res) => {
  const invite = await findInvite(req.params.token);
  if (!invite) return res.status(404).json({ error: "This invitation link is not valid." });

  const state = inviteState(invite);
  if (state !== "pending") return res.status(410).json({ error: STATE_MESSAGES[state], state });

  const [org, inviter] = await Promise.all([Org.findById(invite.orgId).select("name"), User.findById(invite.invitedBy).select("name")]);
  if (!org) return res.status(404).json({ error: "This company no longer exists." });

  res.json({ orgName: org.name, role: invite.role, email: invite.email, invitedBy: inviter?.name || "An admin", expiresAt: invite.expiresAt });
});

// POST /api/invitations/:token/accept -> join the company (must be logged in as the invited email)
router.post("/:token/accept", requireLogin, lookupLimit, async (req, res) => {
  const invite = await findInvite(req.params.token);
  if (!invite) return res.status(404).json({ error: "This invitation link is not valid." });

  const state = inviteState(invite);
  if (state !== "pending") return res.status(410).json({ error: STATE_MESSAGES[state], state });

  const user = await User.findById(req.user.id).select("email");
  if (!user) return res.status(401).json({ error: "user no longer exists" });

  // The link only works for the email it was sent to, so a forwarded link is useless to anyone else
  if (user.email !== invite.email) {
    return res.status(403).json({ error: "This invitation was sent to a different email address. Log in with that account." });
  }

  // Use it up in ONE atomic step. If two requests race, only one of them gets the invitation.
  const used = await Invite.findOneAndUpdate(
    { _id: invite._id, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } },
    { acceptedAt: new Date(), acceptedBy: user._id }
  );
  if (!used) return res.status(410).json({ error: STATE_MESSAGES.accepted, state: "accepted" });

  // If they are already a member (for example invited twice), keep their current role
  const existing = await Membership.findOne({ orgId: invite.orgId, userId: user._id });
  const membership = existing || (await Membership.create({ orgId: invite.orgId, userId: user._id, role: invite.role }));

  const org = await Org.findById(invite.orgId).select("name");
  res.json({ id: org._id, name: org.name, role: membership.role });
});

module.exports = router;
