// server/src/services/context.js
// Turns search hits into the numbered SOURCES the AI will read.
//
// A hit is only ~500 characters, and the answer is often just before or after it ("small-to-big" retrieval).
// So each source also includes the piece before and after it, as long as it is on the SAME PAGE
// (so "page 14" in a citation is always exact).

const Chunk = require("../models/Chunk");

const key = (documentId, chunkIndex) => `${documentId}:${chunkIndex}`;

// Pure function (easy to test): hits + the neighbouring pieces -> sources
function groupSources(hits, neighbours) {
  const lookup = new Map(neighbours.map((n) => [key(n.documentId, n.chunkIndex), n]));
  const used = new Set();
  const sources = [];

  for (const hit of hits) {
    if (used.has(key(hit.documentId, hit.chunkIndex))) continue;   // already shown as a neighbour of a better hit

    const before = lookup.get(key(hit.documentId, hit.chunkIndex - 1));
    const after = lookup.get(key(hit.documentId, hit.chunkIndex + 1));
    const pieces = [];

    if (before && before.page === hit.page && !used.has(key(before.documentId, before.chunkIndex))) pieces.push(before);
    pieces.push(hit);
    if (after && after.page === hit.page && !used.has(key(after.documentId, after.chunkIndex))) pieces.push(after);

    for (const p of pieces) used.add(key(p.documentId, p.chunkIndex));

    sources.push({
      n: sources.length + 1,
      documentId: hit.documentId,
      title: hit.title,
      page: hit.page,
      text: pieces.map((p) => p.text).join("\n"),
    });
  }
  return sources;
}

// Fetch the neighbours from the database, limited to this company
async function buildSources(orgId, hits) {
  const wanted = hits.flatMap((h) => [-1, 1].map((d) => ({ documentId: h.documentId, chunkIndex: h.chunkIndex + d })));
  const neighbours =
    wanted.length === 0
      ? []
      : await Chunk.find({ orgId, $or: wanted }).select("documentId chunkIndex page text").lean();
  return groupSources(hits, neighbours);
}

module.exports = { buildSources, groupSources };
