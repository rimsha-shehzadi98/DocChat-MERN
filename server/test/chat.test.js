// server/test/chat.test.js -- the pieces of the answer pipeline that need no network

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseSse } = require("../src/services/gemini");
const { groupSources } = require("../src/services/context");
const { NotFoundGate, buildContents, citedNumbers, stripCitations } = require("../src/services/chat");

// ----- reading Gemini's stream -----

const sse = (text) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`;

test("parseSse pulls the text out of complete events", () => {
  const { texts, rest } = parseSse(sse("Hello ") + sse("world"));
  assert.deepEqual(texts, ["Hello ", "world"]);
  assert.equal(rest, "");
});

test("parseSse keeps a half-received event for the next chunk", () => {
  const full = sse("one") + sse("two");
  const cut = full.length - 10;
  const first = parseSse(full.slice(0, cut));
  assert.deepEqual(first.texts, ["one"]);
  const second = parseSse(first.rest + full.slice(cut));
  assert.deepEqual(second.texts, ["two"]);
});

test("parseSse copes with Windows line endings and ignores the model's private thinking", () => {
  const thought = `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "secret reasoning", thought: true }, { text: "visible" }] } }] })}\r\n\r\n`;
  assert.deepEqual(parseSse(thought).texts, ["visible"]);
});

test("parseSse ignores garbage", () => {
  assert.deepEqual(parseSse("data: not json\n\n: comment\n\n").texts, []);
});

// ----- the NOT_FOUND gate -----

function run(gate, parts) {
  let shown = "";
  for (const p of parts) shown += gate.push(p);
  shown += gate.finish();
  return shown;
}

test("a normal answer passes straight through", () => {
  const gate = new NotFoundGate();
  assert.equal(run(gate, ["Contractors get ", "5 sick days [1]."]), "Contractors get 5 sick days [1].");
  assert.equal(gate.notFound, false);
});

test("NOT_FOUND is caught even when it arrives in tiny pieces, and nothing is shown", () => {
  const gate = new NotFoundGate();
  assert.equal(run(gate, ["NOT", "_FOU", "ND"]), "");
  assert.equal(gate.notFound, true);
});

test("NOT_FOUND with spaces or a newline before it is still caught", () => {
  const gate = new NotFoundGate();
  assert.equal(run(gate, ["\n  NOT_FOUND\n"]), "");
  assert.equal(gate.notFound, true);
});

test("an answer that only starts like NOT_FOUND is not swallowed", () => {
  const gate = new NotFoundGate();
  assert.equal(run(gate, ["NOTE: fees are due ", "on Monday [1]."]), "NOTE: fees are due on Monday [1].");
  assert.equal(gate.notFound, false);
});

test("a very short answer is not lost when the stream ends", () => {
  const gate = new NotFoundGate();
  assert.equal(run(gate, ["No"]), "No");
});

// ----- citations -----

test("citedNumbers counts only real sources, once each", () => {
  assert.deepEqual(citedNumbers("A [2]. B [1][2]. C [9]. D [0].", 3), [1, 2]);
  assert.deepEqual(citedNumbers("no citations here", 3), []);
});

test("old citations are removed from the history so they cannot be confused with new sources", () => {
  assert.equal(stripCitations("Due on 5 Nov [1]. Fee is 2500 [2][3]."), "Due on 5 Nov. Fee is 2500.");
});

// ----- building the sources -----

const piece = (documentId, chunkIndex, page, text) => ({ documentId, chunkIndex, page, text, title: "f.pdf" });

test("a source includes the pieces before and after, on the same page", () => {
  const hits = [piece("d1", 5, 2, "MIDDLE")];
  const neighbours = [piece("d1", 4, 2, "BEFORE"), piece("d1", 6, 2, "AFTER")];
  const [s] = groupSources(hits, neighbours);
  assert.equal(s.text, "BEFORE\nMIDDLE\nAFTER");
  assert.equal(s.page, 2);
  assert.equal(s.n, 1);
});

test("a neighbour on a different page is left out, so the page number stays exact", () => {
  const hits = [piece("d1", 5, 2, "MIDDLE")];
  const neighbours = [piece("d1", 4, 1, "PREVIOUS PAGE"), piece("d1", 6, 2, "AFTER")];
  assert.equal(groupSources(hits, neighbours)[0].text, "MIDDLE\nAFTER");
});

test("two hits next to each other become one source, not the same text twice", () => {
  const hits = [piece("d1", 5, 1, "FIVE"), piece("d1", 6, 1, "SIX")];
  const neighbours = [piece("d1", 4, 1, "FOUR"), piece("d1", 6, 1, "SIX"), piece("d1", 5, 1, "FIVE"), piece("d1", 7, 1, "SEVEN")];
  const sources = groupSources(hits, neighbours);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].text, "FOUR\nFIVE\nSIX");
});

test("pieces of different documents are never mixed", () => {
  const hits = [piece("d1", 1, 1, "ONE-A"), piece("d2", 2, 1, "TWO-A")];
  const neighbours = [piece("d1", 2, 1, "ONE-B"), piece("d2", 1, 1, "TWO-B")];
  const sources = groupSources(hits, neighbours);
  assert.equal(sources.length, 2);
  assert.ok(!sources[0].text.includes("TWO"));
  assert.ok(!sources[1].text.includes("ONE"));
});

// ----- the prompt -----

test("the prompt holds the numbered sources and the question, after the earlier turns", () => {
  const history = [
    { role: "user", text: "Who is the student?" },
    { role: "assistant", text: "Rimsha [1]." },
  ];
  const sources = [{ n: 1, title: "a.pdf", page: 3, text: "Fee is 2500" }];
  const contents = buildContents(history, "And the fee?", sources);

  assert.equal(contents.length, 3);
  assert.equal(contents[1].role, "model");
  assert.equal(contents[1].parts[0].text, "Rimsha.");                    // old citation stripped
  const last = contents[2].parts[0].text;
  assert.match(last, /\[1\] File: a\.pdf \(page 3\)\nFee is 2500/);
  assert.match(last, /QUESTION: And the fee\?$/);
});
