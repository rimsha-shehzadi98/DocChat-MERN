// server/src/models/Membership.js
// "This user belongs to this org, with this role."
// One person can have many memberships (one per company), each with its own role.

const { Schema, model } = require("mongoose");

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true },
    role: { type: String, enum: ["admin", "member"], default: "member" },
  },
  { timestamps: true }
);

// A user can only be in the same org once
membershipSchema.index({ userId: 1, orgId: 1 }, { unique: true });

module.exports = model("Membership", membershipSchema);
