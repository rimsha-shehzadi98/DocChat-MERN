// server/src/services/invites.js -- the small rules behind invitations

const crypto = require("node:crypto");

const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

// A long random secret for the link. Only its hash is stored.
function generateToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

const expiryFromNow = (now = Date.now()) => new Date(now + INVITE_DAYS * DAY_MS);

// Where is this invitation in its life?  pending | accepted | revoked | expired
function inviteState(invite, now = Date.now()) {
  if (invite.acceptedAt) return "accepted";
  if (invite.revokedAt) return "revoked";
  if (new Date(invite.expiresAt).getTime() <= now) return "expired";
  return "pending";
}

const STATE_MESSAGES = {
  accepted: "This invitation has already been used.",
  revoked: "This invitation was cancelled by an admin.",
  expired: "This invitation has expired. Ask an admin to send a new one.",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const isEmail = (value) => typeof value === "string" && value.length <= 254 && EMAIL_PATTERN.test(value.trim());

module.exports = { INVITE_DAYS, hashToken, generateToken, expiryFromNow, inviteState, STATE_MESSAGES, isEmail };
