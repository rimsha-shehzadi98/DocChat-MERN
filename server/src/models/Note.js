// server/src/models/Note.js -- describes what a note looks like in MongoDB

const { Schema, model } = require("mongoose");

const noteSchema = new Schema(
  {
    // Every note belongs to exactly one company. Every query must filter on this.
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true, index: true },
    text: { type: String, required: true, trim: true },
  },
  { timestamps: true }          // adds createdAt and updatedAt automatically
);

module.exports = model("Note", noteSchema);
