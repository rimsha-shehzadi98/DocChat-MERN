// server/src/models/Document.js -- one uploaded PDF

const { Schema, model } = require("mongoose");

const documentSchema = new Schema(
  {
    // Every document belongs to exactly one company. Every query must filter on this.
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true, index: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },

    title: { type: String, required: true, trim: true },       // the original file name
    storageKey: { type: String, required: true },              // where the file lives (never sent to the browser)
    size: { type: Number, required: true },                    // bytes
    pageCount: Number,                                         // filled in by the worker
    chunkCount: Number,                                        // how many searchable pieces it was cut into

    // uploaded -> processing -> ready   (or failed)
    status: {
      type: String,
      enum: ["uploaded", "processing", "ready", "failed"],
      default: "uploaded",
    },
    errorMessage: String,                                      // why it failed, if it did
  },
  { timestamps: true }
);

module.exports = model("Document", documentSchema);
