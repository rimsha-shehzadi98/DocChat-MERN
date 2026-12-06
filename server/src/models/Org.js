// server/src/models/Org.js -- a company

const { Schema, model } = require("mongoose");

const orgSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

module.exports = model("Org", orgSchema);
