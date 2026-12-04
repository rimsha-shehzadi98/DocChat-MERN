// server/src/models/User.js -- one document per registered person

const { Schema, model } = require("mongoose");

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,        // no two users can share an email
      lowercase: true,     // "A@x.com" and "a@x.com" are the same person
      trim: true,
    },
    // We store a hash of the password, never the password itself
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = model("User", userSchema);
