// server/scripts/evalRetrieval.js
// Measures how good search is, and compares ways of improving it. Run:  npm run eval
//
// It needs NO database or worker: it reads the PDFs in uploads/, cuts and embeds them in memory
// for each "variant" (a combination of settings), asks the questions in eval/questions.json,
// and counts how often the right passage comes back.
//
//   hit@1  = the right passage was the very first result
//   hit@3  = it was in the top 3        hit@5 = in the top 5
//   MRR    = average of 1/rank (1.0 would mean always first)

const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ quiet: true });
const { extractPages } = require("../src/services/pdfText");
const { chunkText } = require("../src/services/chunker");

const KEY = process.env.GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- loading the documents ----------
function findPdfs(dir) {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (p.toLowerCase().endsWith(".pdf")) out.push(p);
    }
  })(dir);
  return out;
}

async function loadPages() {
  const pages = [];
  for (const file of findPdfs(path.join(__dirname, "../uploads"))) {
    const title = path.basename(file).replace(/^[0-9a-f-]{36}-/, "");
    if (/^(temp|acme|globex|scanned|queue-check|job-test)/i.test(title)) continue;   // leftovers from tests
    const { pages: ps } = await extractPages(fs.readFileSync(file));
    for (const p of ps) pages.push({ title, page: p.page, text: p.text });
  }
  return pages;
}

// ---------- embeddings (self-contained so we can vary model, size and options) ----------
async function embed(texts, { model, dims, taskType }) {
  const out = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${BASE}/${model}:batchEmbedContents`, {
        method: "POST",
        headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: batch.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] },
            ...(taskType ? { taskType } : {}),
            ...(dims ? { outputDimensionality: dims } : {}),
          })),
        }),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < 5) { await sleep(2500 * 2 ** attempt); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
      out.push(...(await res.json()).embeddings.map((e) => e.values));
      break;
    }
  }
  return out;
}

const cosine = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

// ---------- keyword search (BM25), for the "hybrid" variants ----------
const STOP = new Set("a an and are as at be by for from has have how in is it its of on or she her he his that the their this to was what when where which who whose with does did do".split(" "));
// A crude stemmer, like MongoDB's text search does: "yearly" and "years" both become "year"
const stem = (t) => (t.length > 4 ? t.replace(/(ingly|edly|ing|ies|ly|ed|es|s)$/, "") : t);
const tokens = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((t) => !STOP.has(t)).map(stem);

function bm25Scores(chunks, query) {
  const docs = chunks.map((c) => tokens(c.title + " " + c.text));
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const df = new Map();
  docs.forEach((d) => new Set(d).forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const q = [...new Set(tokens(query))];
  return docs.map((d) => {
    const tf = new Map();
    d.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
    let s = 0;
    for (const t of q) {
      if (!tf.has(t)) continue;
      const idf = Math.log(1 + (docs.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
      const f = tf.get(t);
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.length / avg))));
    }
    return s;
  });
}

const ranking = (scores) => scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);

// Reciprocal Rank Fusion: combine two ranked lists. A chunk near the top of BOTH wins.
function fuse(rankA, rankB, k = 60) {
  const score = new Map();
  [rankA, rankB].forEach((r) => r.forEach((idx, pos) => score.set(idx, (score.get(idx) || 0) + 1 / (k + pos + 1))));
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([idx]) => idx);
}

// ---------- variants ----------
const nice = (t) => t.replace(/\.pdf$/i, "").replace(/[_]+/g, " ");
const CHUNK = (size, overlap) => ({ size, overlap });

const E1 = "gemini-embedding-001";
const BASE_V = { size: 500, overlap: 100, prefix: true, dims: 768, model: E1 };
const VARIANTS = [
  { name: "A  baseline (1000 chars, plain)", ...BASE_V, size: 1000, overlap: 200, prefix: false, mode: "vector" },
  { name: "B  smaller pieces (500)", ...BASE_V, prefix: false, mode: "vector" },
  { name: "C  + file name in each piece", ...BASE_V, mode: "vector" },
  { name: "D  + keywords, equal merge (RRF)", ...BASE_V, mode: "hybrid" },
  { name: "K  keywords re-order only if within 0.03", ...BASE_V, mode: "gated", delta: 0.03 },
  { name: "L  keywords re-order only if within 0.05", ...BASE_V, mode: "gated", delta: 0.05 },
  { name: "M  keywords re-order only if within 0.08", ...BASE_V, mode: "gated", delta: 0.08 },
  { name: "N  keywords re-order only if within 0.12", ...BASE_V, mode: "gated", delta: 0.12 },
];

// Chunks and embeddings are the same for variants with the same settings, so make them only once
const cache = new Map();
async function prepare(v, pages, questions) {
  const key = [v.size, v.overlap, v.prefix, v.dims, v.model].join("|");
  if (cache.has(key)) return cache.get(key);

  const chunks = [];
  for (const p of pages) for (const text of chunkText(p.text, CHUNK(v.size, v.overlap))) chunks.push({ title: p.title, page: p.page, text });
  const embedTexts = chunks.map((c) => (v.prefix ? `${nice(c.title)} (page ${c.page})\n${c.text}` : c.text));
  const opts = { model: v.model, dims: v.dims };
  const chunkVecs = await embed(embedTexts, { ...opts, taskType: v.noTaskType ? undefined : "RETRIEVAL_DOCUMENT" });
  const queryVecs = await embed(questions.map((q) => q.q), { ...opts, taskType: v.noTaskType ? undefined : "RETRIEVAL_QUERY" });
  const prepared = { chunks, chunkVecs, queryVecs };
  cache.set(key, prepared);
  return prepared;
}

async function runVariant(v, pages, questions) {
  const { chunks, chunkVecs, queryVecs } = await prepare(v, pages, questions);

  const result = { name: v.name, chunks: chunks.length, hits: [], positiveTop: [], negativeTop: [] };
  questions.forEach((q, qi) => {
    const sims = chunkVecs.map((cv) => cosine(queryVecs[qi], cv));
    const vecRank = ranking(sims);
    let order = vecRank;
    if (v.mode === "hybrid") {
      order = fuse(vecRank, ranking(bm25Scores(chunks, q.q)));
    } else if (v.mode === "gated") {
      // Keywords may only re-order pieces whose meaning score is within `delta` of the best one.
      // Everything further away keeps its meaning-only order, so a weak word match cannot jump the queue.
      const kw = bm25Scores(chunks, q.q);
      const kwRank = ranking(kw).filter((i) => kw[i] > 0);
      const vecPos = new Map(vecRank.map((idx, pos) => [idx, pos]));
      const kwPos = new Map(kwRank.map((idx, pos) => [idx, pos]));
      const best = sims[vecRank[0]];
      const within = vecRank.filter((i) => sims[i] >= best - v.delta);
      const rest = vecRank.filter((i) => sims[i] < best - v.delta);
      const fusedScore = (i) => 1 / (60 + vecPos.get(i) + 1) + (kwPos.has(i) ? 1 / (60 + kwPos.get(i) + 1) : 0);
      order = [...within.sort((a, b) => fusedScore(b) - fusedScore(a)), ...rest];
    } else if (v.mode === "bonus") {
      // Keep the meaning score, and add a small bonus (0 to lambda) for how well the words match
      const kw = bm25Scores(chunks, q.q);
      const best = Math.max(...kw);
      order = ranking(sims.map((s, i) => s + (best > 0 ? v.lambda * (kw[i] / best) : 0)));
    }

    if (q.negative) { result.negativeTop.push(sims[vecRank[0]]); return; }
    result.positiveTop.push(sims[vecRank[0]]);
    const found = order.findIndex((idx) => q.any.some((phrase) => chunks[idx].text.toLowerCase().includes(phrase.toLowerCase())));
    result.hits.push(found === -1 ? Infinity : found + 1);
  });
  return result;
}

const pct = (n, total) => `${Math.round((n / total) * 100)}%`.padStart(4);

(async () => {
  if (!KEY) throw new Error("GEMINI_API_KEY is missing in server/.env");
  const pages = await loadPages();
  const { questions } = JSON.parse(fs.readFileSync(path.join(__dirname, "../eval/questions.json"), "utf8"));
  const real = questions.filter((q) => !q.negative).length;
  console.log(`${pages.length} pages from ${new Set(pages.map((p) => p.title)).size} documents, ${real} questions with answers, ${questions.length - real} without.\n`);
  console.log("variant                                   pieces  hit@1  hit@3  hit@5   MRR");

  for (const v of VARIANTS) {
    try {
      const r = await runVariant(v, pages, questions);
      const n = r.hits.length;
      const at = (k) => r.hits.filter((h) => h <= k).length;
      const mrr = r.hits.reduce((s, h) => s + (h === Infinity ? 0 : 1 / h), 0) / n;
      console.log(`${r.name.padEnd(41)} ${String(r.chunks).padStart(5)}  ${pct(at(1), n)}   ${pct(at(3), n)}   ${pct(at(5), n)}   ${mrr.toFixed(2)}`);
      if (process.argv.includes("--misses")) {
        questions.filter((q) => !q.negative).forEach((q, i) => r.hits[i] > 5 && console.log(`      missed: "${q.q}"`));
      }
      if (process.argv.includes("--scores")) {
        const avg = (a) => (a.reduce((s, x) => s + x, 0) / a.length).toFixed(2);
        console.log(`      top score: with answer avg ${avg(r.positiveTop)} (lowest ${Math.min(...r.positiveTop).toFixed(2)}), without answer avg ${avg(r.negativeTop)} (highest ${Math.max(...r.negativeTop).toFixed(2)})`);
      }
    } catch (err) {
      console.log(`${v.name.padEnd(41)} skipped: ${err.message.slice(0, 90)}`);
    }
  }
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
