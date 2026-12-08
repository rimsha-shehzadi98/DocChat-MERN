// server/src/services/retrieval.js
// Finds the pieces of a company's documents that best match a question, using TWO searches combined:
//
//   1. by MEANING   - embeddings: "money back" finds a paragraph about refunds
//   2. by WORDS     - keywords: "CGPA" or "Voucher No. 1618208" must appear in the text
//
// Each is good where the other is weak. Meaning decides first; among pieces that are about equally close in
// meaning, the ones that also contain the question's words go first.

const Chunk = require("../models/Chunk");
const { embedQuery } = require("./embeddings");
const { INDEX_NAME } = require("../config/search");

const CANDIDATES = 20;      // how many pieces each search contributes before merging
// keywords only re-order pieces within this meaning-score distance of the best (0 = meaning only)
const CLOSE = process.env.SEARCH_CLOSE !== undefined ? Number(process.env.SEARCH_CLOSE) : 0.05;

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// Search 1: nearest by meaning. `filter: { orgId }` is what keeps companies apart.
function searchByMeaning(orgId, queryVector) {
  return Chunk.aggregate([
    {
      $vectorSearch: {
        index: INDEX_NAME,
        path: "embedding",
        queryVector,
        numCandidates: 100,
        limit: CANDIDATES,
        filter: { orgId },
      },
    },
    { $project: { text: 1, title: 1, page: 1, chunkIndex: 1, documentId: 1, score: { $meta: "vectorSearchScore" } } },
  ]);
}

// Search 2: pieces containing the question's words (MongoDB text index, again limited to this company)
let warned = false;
async function searchByWords(orgId, query) {
  try {
    return await Chunk.find({ orgId, $text: { $search: query } }, { score: { $meta: "textScore" } })
      .sort({ score: { $meta: "textScore" } })
      .limit(CANDIDATES)
      .select("text title page chunkIndex documentId")
      .lean();
  } catch (err) {
    if (!warned) {
      warned = true;
      console.error("Keyword search unavailable, using meaning only:", err.message);
    }
    return [];
  }
}

// Returns up to `limit` results: { chunkId, documentId, title, page, text, score, matchedBy }
async function searchChunks(orgId, query, { limit = 5 } = {}) {
  const queryVector = await embedQuery(query);

  const [byMeaning, byWords] = await Promise.all([searchByMeaning(orgId, queryVector), searchByWords(orgId, query)]);

  const pieces = new Map();                                    // chunk id -> info
  for (const hit of byMeaning) {
    pieces.set(String(hit._id), { ...hit, matchedBy: ["meaning"] });
  }
  for (const hit of byWords) {
    const id = String(hit._id);
    if (pieces.has(id)) pieces.get(id).matchedBy.push("words");
    else pieces.set(id, { ...hit, score: undefined, matchedBy: ["words"] });
  }

  // Pieces found only by keywords have no similarity score yet. Work it out so every candidate has one.
  const missing = [...pieces.entries()].filter(([, p]) => p.score === undefined).map(([id]) => id);
  if (missing.length > 0) {
    const full = await Chunk.find({ _id: { $in: missing } }).select("+embedding").lean();
    for (const c of full) pieces.get(String(c._id)).score = cosine(queryVector, c.embedding);
  }

  // Keywords may only RE-ORDER pieces that are already about as close in meaning as the best one
  // (within CLOSE). Further away, meaning decides alone, so one weak word match (like "yearly" matching
  // "per year") can never beat a clearly better answer. Measured with `npm run eval`.
  const ids = [...pieces.keys()];
  const best = Math.max(...ids.map((id) => pieces.get(id).score));
  const meaningPos = new Map(byMeaning.map((h, i) => [String(h._id), i]));
  const wordsPos = new Map(byWords.map((h, i) => [String(h._id), i]));
  const mixed = (id) => (meaningPos.has(id) ? 1 / (60 + meaningPos.get(id) + 1) : 0) + (wordsPos.has(id) ? 1 / (60 + wordsPos.get(id) + 1) : 0);

  const byScore = (a, b) => pieces.get(b).score - pieces.get(a).score;
  const close = ids.filter((id) => pieces.get(id).score >= best - CLOSE).sort((a, b) => mixed(b) - mixed(a));
  const rest = ids.filter((id) => pieces.get(id).score < best - CLOSE).sort(byScore);
  const order = [...close, ...rest].slice(0, limit);

  return order.map((id) => {
    const p = pieces.get(id);
    return {
      chunkId: p._id,
      documentId: p.documentId,
      title: p.title,
      page: p.page,
      chunkIndex: p.chunkIndex,
      text: p.text,
      score: Math.round((p.score ?? 0) * 1000) / 1000,
      matchedBy: p.matchedBy,
    };
  });
}

module.exports = { searchChunks };
