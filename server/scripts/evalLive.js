// server/scripts/evalLive.js
// The same benchmark as `npm run eval`, but through the REAL search code and the REAL database.
// Run it after changing how documents are processed or searched:   npm run eval:live
//
// It searches the company that owns the documents named in eval/questions.json (found automatically).

const dns = require("node:dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Chunk = require("../src/models/Chunk");
const Document = require("../src/models/Document");
const { searchChunks } = require("../src/services/retrieval");

async function main() {
  await connectDB();
  await Chunk.createIndexes();                                  // makes sure the keyword index exists

  // Which company? The one that owns the most documents that are ready.
  const docs = await Document.find({ status: "ready", title: { $not: /^(temp|acme|globex|scanned|queue-check|job-test)/i } });
  if (docs.length === 0) throw new Error("No ready documents found. Upload some and wait for Ready.");
  const counts = new Map();
  for (const d of docs) counts.set(String(d.orgId), (counts.get(String(d.orgId)) || 0) + 1);
  const orgId = new mongoose.Types.ObjectId([...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]);

  const { questions } = JSON.parse(fs.readFileSync(path.join(__dirname, "../eval/questions.json"), "utf8"));
  const real = questions.filter((q) => !q.negative);
  console.log(`Searching ${docs.filter((d) => String(d.orgId) === String(orgId)).length} documents with ${real.length} questions...\n`);

  const ranks = [];
  const via = { meaning: 0, words: 0, both: 0 };
  for (const q of real) {
    const hits = await searchChunks(orgId, q.q, { limit: 5 });
    const at = hits.findIndex((h) => q.any.some((phrase) => h.text.toLowerCase().includes(phrase.toLowerCase())));
    ranks.push(at === -1 ? Infinity : at + 1);
    if (at !== -1) {
      const m = hits[at].matchedBy;
      via[m.length === 2 ? "both" : m[0]]++;
    }
    if (at === -1 || at > 0) {
      console.log(`  ${at === -1 ? "MISSED " : `rank ${at + 1}  `} "${q.q}"`);
    }
  }

  const n = ranks.length;
  const within = (k) => Math.round((ranks.filter((r) => r <= k).length / n) * 100);
  const mrr = ranks.reduce((s, r) => s + (r === Infinity ? 0 : 1 / r), 0) / n;
  console.log(`\nright answer first: ${within(1)}%   in top 3: ${within(3)}%   in top 5: ${within(5)}%   MRR: ${mrr.toFixed(2)}`);
  console.log(`the right piece was found by: meaning only ${via.meaning}, words only ${via.words}, both ${via.both}`);
}

main()
  .catch((err) => {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
