// server/src/routes/chat.js -- ask a question, get a cited answer streamed back as it is written
//
//   question -> search (stage 7) -> numbered sources (+ neighbouring pieces) -> Gemini writes the answer
//
// The reply is a stream of "server-sent events" so the browser can show words as they appear:
//   status   {step}                         "searching" / "answering"
//   sources  [{n, documentId, title, page, snippet}]
//   token    {text}                         the next piece of the answer
//   done     {notFound, cited, messageId}
//   error    {message}

const express = require("express");
const Document = require("../models/Document");
const Message = require("../models/Message");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember } = require("../middleware/requireOrgMember");
const rateLimit = require("../middleware/rateLimit");
const { searchChunks } = require("../services/retrieval");
const { buildSources } = require("../services/context");
const { streamText, GeminiError } = require("../services/gemini");
const { SYSTEM_PROMPT, buildContents, condenseQuestion, NotFoundGate, citedNumbers } = require("../services/chat");

const router = express.Router();
router.use(requireLogin, requireOrgMember);

const askLimit = rateLimit({ windowMs: 60_000, max: 20, message: "You are asking too fast. Please wait a moment." });

// The browser sends the earlier turns so follow-up questions make sense. Keep only what we trust and can afford.
function cleanHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string" && t.text.trim())
    .slice(-6)
    .map((t) => ({ role: t.role, text: t.text.trim().slice(0, 1500) }));
}

// GET /api/chat/history -> this user's recent questions and answers in this company
router.get("/history", async (req, res) => {
  const messages = await Message.find({ orgId: req.org.id, userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  res.json(messages.reverse());                       // oldest first, like a chat
});

// DELETE /api/chat/history -> clear it
router.delete("/history", async (req, res) => {
  await Message.deleteMany({ orgId: req.org.id, userId: req.user.id });
  res.status(204).send();
});

// POST /api/chat   body: { question, history: [{ role: "user"|"assistant", text }] }
router.post("/", askLimit, async (req, res) => {
  const question = String(req.body.question || "").trim();
  if (!question) return res.status(400).json({ error: "question is required" });
  if (question.length > 500) return res.status(400).json({ error: "question is too long (max 500 characters)" });
  const history = cleanHistory(req.body.history);

  // From here on we reply as a stream
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",                        // tell proxies not to hold the stream back
  });
  res.flushHeaders();
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  // If the user closes the tab or presses Stop, stop paying for an answer nobody will read
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  const record = { orgId: req.org.id, userId: req.user.id, question, answer: "", notFound: false, sources: [], cited: [] };

  try {
    send("status", { step: "searching" });

    // 1. Find the best pieces. Follow-ups ("and her email?") are first rewritten as complete questions.
    const searchText = await condenseQuestion(history, question, controller.signal);
    let hits = await searchChunks(req.org.id, searchText, { limit: 6 });

    // Ignore pieces of documents that were just deleted (the search index can lag a moment)
    const docs = await Document.find({ _id: { $in: hits.map((h) => h.documentId) }, orgId: req.org.id }).select("title");
    const titles = new Map(docs.map((d) => [String(d._id), d.title]));
    hits = hits.filter((h) => titles.has(String(h.documentId))).map((h) => ({ ...h, title: titles.get(String(h.documentId)) }));

    if (hits.length === 0) {
      record.notFound = true;
      const saved = await Message.create(record);
      send("done", { notFound: true, cited: [], messageId: saved._id });
      return res.end();
    }

    // 2. Build the numbered sources the AI is allowed to use, and show them straight away
    const sources = await buildSources(req.org.id, hits);
    record.sources = sources.map((s) => ({ n: s.n, documentId: s.documentId, title: s.title, page: s.page, snippet: s.text.slice(0, 400) }));
    send("sources", record.sources);

    // 3. Stream the answer
    send("status", { step: "answering" });
    const gate = new NotFoundGate();
    let answer = "";

    for await (const delta of streamText({
      system: SYSTEM_PROMPT,
      contents: buildContents(history, question, sources),
      signal: controller.signal,
    })) {
      const visible = gate.push(delta);
      if (gate.notFound) break;
      if (visible) {
        answer += visible;
        send("token", { text: visible });
      }
    }
    const tail = gate.finish();
    if (tail && !gate.notFound) {
      answer += tail;
      send("token", { text: tail });
    }

    record.notFound = gate.notFound;
    record.answer = gate.notFound ? "" : answer.trim();
    record.cited = gate.notFound ? [] : citedNumbers(record.answer, sources.length);

    const saved = await Message.create(record);
    send("done", { notFound: record.notFound, cited: record.cited, messageId: saved._id });
    res.end();
  } catch (err) {
    if (controller.signal.aborted) return;            // the user left: nothing to report
    console.error("Chat failed:", err.message);
    const message = err instanceof GeminiError ? err.message : "Something went wrong while answering. Please try again.";
    send("error", { message });
    res.end();
  }
});

module.exports = router;
