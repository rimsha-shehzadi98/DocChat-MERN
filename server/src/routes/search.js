// server/src/routes/search.js -- find the document pieces that best match a question

const express = require("express");
const Chunk = require("../models/Chunk");
const Document = require("../models/Document");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember } = require("../middleware/requireOrgMember");
const { embedQuery } = require("../services/embeddings");

const router = express.Router();
router.use(requireLogin, requireOrgMember);

const { INDEX_NAME } = require("../config/search");

// POST /api/search   body: { query: "how many sick days do contractors get?" }
router.post("/", async (req, res) => {
  const query = String(req.body.query || "").trim();
  if (!query) {
    return res.status(400).json({ error: "query is required" });
  }
  if (query.length > 500) {
    return res.status(400).json({ error: "query is too long (max 500 characters)" });
  }

  // 1. Turn the question into numbers, the same way the chunks were
  const queryVector = await embedQuery(query);

  // 2. Find the nearest chunks.  THE LINE THAT KEEPS COMPANIES APART is `filter: { orgId }`.
  //    req.org.id was verified against the database by requireOrgMember, never taken from the request body.
  let hits;
  try {
    hits = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: INDEX_NAME,
          path: "embedding",
          queryVector,
          numCandidates: 100,
          limit: 6,
          filter: { orgId: req.org.id },
        },
      },
      { $project: { text: 1, page: 1, documentId: 1, score: { $meta: "vectorSearchScore" } } },
    ]);
  } catch (err) {
    console.error("Vector search failed:", err.message);
    return res.status(503).json({ error: "search is not ready yet (the vector index may still be building)" });
  }

  // 3. Add the file names
  const docs = await Document.find({ _id: { $in: hits.map((h) => h.documentId) }, orgId: req.org.id }).select("title");
  const titles = new Map(docs.map((d) => [String(d._id), d.title]));

  res.json({
    query,
    results: hits
      // The index can lag a moment behind a deletion, so drop hits whose document no longer exists
      .filter((h) => titles.has(String(h.documentId)))
      .map((h) => ({
        chunkId: h._id,
        documentId: h.documentId,
        title: titles.get(String(h.documentId)),
        page: h.page,
        text: h.text,
        score: Math.round(h.score * 1000) / 1000,
      })),
  });
});

module.exports = router;
