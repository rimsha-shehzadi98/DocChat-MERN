// server/src/jobs/processDocument.js -- what the worker does for ONE document
//
//   read the PDF  ->  text per page  ->  chunks  ->  embeddings  ->  save chunks  ->  status "ready"

const { UnrecoverableError } = require("bullmq");
const Document = require("../models/Document");
const Chunk = require("../models/Chunk");
const storage = require("../services/storage");
const { extractPages } = require("../services/pdfText");
const { chunkText, withContext } = require("../services/chunker");
const { embedDocuments } = require("../services/embeddings");
const { INDEX_NAME } = require("../config/search");

// A problem that retrying can never fix (for example a scanned PDF with no text): fail at once
class NoTextError extends UnrecoverableError {}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Atlas adds new chunks to its vector index a few seconds AFTER they are saved. If we said "ready" straight
// away, a question asked right then would miss this document. So we search for the document's own first chunk
// until it shows up, and only then call it ready.
async function waitUntilSearchable(doc, probeVector, maxSeconds = 90) {
  const end = Date.now() + maxSeconds * 1000;
  while (Date.now() < end) {
    const found = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: INDEX_NAME,
          path: "embedding",
          queryVector: probeVector,
          numCandidates: 10,
          limit: 1,
          filter: { orgId: doc.orgId, documentId: doc._id },
        },
      },
      { $project: { _id: 1 } },
    ]);
    if (found.length > 0) return true;
    await sleep(2000);
  }
  return false;                                   // still building: mark ready anyway, search catches up shortly
}

async function processDocument(job) {
  const { documentId } = job.data;

  const doc = await Document.findById(documentId);
  if (!doc) return { skipped: "document was deleted" };      // deleted while waiting in the queue: nothing to do

  const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts || 1);

  try {
    await Document.updateOne({ _id: doc._id }, { status: "processing", $unset: { errorMessage: "" } });

    // 1. Read the file and pull the text out of every page
    const buffer = await storage.read(doc.storageKey);
    const { pageCount, pages } = await extractPages(buffer);

    // 2. Cut each page into overlapping chunks. A chunk never crosses a page, so "page 14" is always exact.
    const pieces = [];
    for (const { page, text } of pages) {
      for (const piece of chunkText(text)) {
        pieces.push({ page, text: piece });
      }
    }
    if (pieces.length === 0) {
      throw new NoTextError("No readable text found. This may be a scanned document (images only).");
    }

    // 3. Turn every chunk into an embedding (with the file name and page in front, see withContext)
    const vectors = await embedDocuments(
      pieces.map((p) => withContext(doc.title, p.page, p.text)),
      async (done, total) => job.updateProgress?.(Math.round((done / total) * 100))
    );

    // 4. Save. Remove any chunks from an earlier attempt first, so a retry never creates duplicates.
    await Chunk.deleteMany({ documentId: doc._id });
    await Chunk.insertMany(
      pieces.map((p, i) => ({
        orgId: doc.orgId,                     // copied from the document: this is the company filter
        documentId: doc._id,
        title: doc.title,
        page: p.page,
        chunkIndex: i,
        text: p.text,
        embedding: vectors[i],
      }))
    );

    // 5. Don't say "ready" until a search can actually find it
    await waitUntilSearchable(doc, vectors[0]);

    await Document.updateOne({ _id: doc._id }, { status: "ready", pageCount, chunkCount: pieces.length });
    return { ok: true, pageCount, chunks: pieces.length };
  } catch (err) {
    const giveUp = lastAttempt || err instanceof UnrecoverableError;
    if (giveUp) {
      // No more retries: show the failure to the user
      await Document.updateOne({ _id: doc._id }, { status: "failed", errorMessage: err.message.slice(0, 300) });
    } else {
      await Document.updateOne({ _id: doc._id }, { status: "uploaded" }); // waiting for the next try
    }
    throw err;                                               // tell BullMQ it failed, so it can retry
  }
}

module.exports = processDocument;
