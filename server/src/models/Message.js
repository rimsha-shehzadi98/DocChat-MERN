// server/src/models/Message.js -- one question and its answer (the chat history)

const { Schema, model } = require("mongoose");

const sourceSchema = new Schema(
  {
    n: Number,                                   // the [n] number used in the answer
    documentId: { type: Schema.Types.ObjectId, ref: "Document" },
    title: String,
    page: Number,
    snippet: String,
  },
  { _id: false }
);

const messageSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: "Org", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    question: { type: String, required: true },
    answer: { type: String, default: "" },
    notFound: { type: Boolean, default: false },   // the documents did not contain the answer
    sources: [sourceSchema],
    cited: [Number],                               // which sources the answer actually used
  },
  { timestamps: true }
);

messageSchema.index({ orgId: 1, userId: 1, createdAt: -1 });

module.exports = model("Message", messageSchema);
