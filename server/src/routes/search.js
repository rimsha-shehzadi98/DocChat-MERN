// server/src/routes/search.js -- find the document pieces that best match a question

const express = require("express");
const Document = require("../models/Document");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember } = require("../middleware/requireOrgMember");
const { searchChunks } = require("../services/retrieval");

const router = express.Router();
router.use(requireLogin, requireOrgMember);

// POST /api/search   body: { query: "how many sick days do contractors get?" }
router.post("/", async (req, res) => {
  const query = String(req.body.query || "").trim();
  if (!query) {
    return res.status(400).json({ error: "query is required" });
  }
  if (query.length > 500) {
    return res.status(400).json({ error: "query is too long (max 500 characters)" });
  }

  // req.org.id was verified against the database by requireOrgMember, never taken from the request body.
  // searchChunks only ever looks at pieces with that orgId.
  let hits;
  try {
    hits = await searchChunks(req.org.id, query, { limit: 5 });
  } catch (err) {
    console.error("Search failed:", err.message);
    return res.status(503).json({ error: "search is not ready yet (the vector index may still be building)" });
  }

  // Use the document's current title, and drop hits whose document was just deleted
  // (the index can lag a moment behind a deletion).
  const docs = await Document.find({ _id: { $in: hits.map((h) => h.documentId) }, orgId: req.org.id }).select("title");
  const titles = new Map(docs.map((d) => [String(d._id), d.title]));

  res.json({
    query,
    results: hits
      .filter((h) => titles.has(String(h.documentId)))
      .map((h) => ({ ...h, title: titles.get(String(h.documentId)) })),
  });
});

module.exports = router;
