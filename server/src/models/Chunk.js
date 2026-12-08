// server/src/models/Chunk.js -- one searchable piece of a document

const { Schema, model } = require("mongoose");

const chunkSchema = new Schema(
  {
    // orgId is stored on EVERY chunk. The search always filters on it. This is what keeps companies apart.
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true },
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },

    title: { type: String, default: "" },              // the file name, copied here so keyword search can use it
    page: { type: Number, required: true },            // which PDF page the text came from (starts at 1)
    chunkIndex: { type: Number, required: true },      // position within the document
    text: { type: String, required: true },

    // The embedding: the list of numbers that represents the meaning of `text`.
    // select:false = normal queries don't load these big arrays unless asked.
    embedding: { type: [Number], required: true, select: false },
  },
  { timestamps: true }
);

// Keyword search index. Starting with orgId means every keyword search is limited to one company first.
chunkSchema.index({ orgId: 1, title: "text", text: "text" });

module.exports = model("Chunk", chunkSchema);
