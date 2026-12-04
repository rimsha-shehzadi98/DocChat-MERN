// server/src/models/Note.js -- describes what a note looks like in MongoDB

const { Schema, model } = require("mongoose");

const noteSchema = new Schema(
  {
    text: { type: String, required: true, trim: true },
  },
  { timestamps: true }             // adds createdAt and updatedAt automatically
);

module.exports = model("Note", noteSchema);
