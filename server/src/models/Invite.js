// server/src/models/Invite.js -- "this email is invited to join this company with this role"

const { Schema, model } = require("mongoose");

const inviteSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ["admin", "member"], default: "member" },

    // We store only a HASH of the secret in the link, like a password. A database leak then gives nobody a working link.
    tokenHash: { type: String, required: true, unique: true },

    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: Date,
    acceptedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: Date,
  },
  { timestamps: true }
);

inviteSchema.index({ orgId: 1, email: 1 });

module.exports = model("Invite", inviteSchema);
