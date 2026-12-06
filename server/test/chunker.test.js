// server/test/chunker.test.js -- the text-cutting logic and the PDF reader. No server or network needed.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chunkText } = require("../src/services/chunker");
const { extractPages } = require("../src/services/pdfText");
const { textPdf } = require("./helpers");

const sentence = (n) => `This is sentence number ${n} and it talks about something specific.`;
const longText = Array.from({ length: 60 }, (_, i) => sentence(i)).join(" ");

test("short text stays in one chunk", () => {
  assert.deepEqual(chunkText("Contractors receive 5 sick days per year."), ["Contractors receive 5 sick days per year."]);
});

test("long text is cut into several chunks, none longer than the limit", () => {
  const chunks = chunkText(longText, { size: 500, overlap: 100 });
  assert.ok(chunks.length > 3);
  for (const c of chunks) assert.ok(c.length <= 500, `chunk too long: ${c.length}`);
});

test("neighbouring chunks overlap, so an idea on a boundary is not lost", () => {
  const chunks = chunkText(longText, { size: 500, overlap: 100 });
  for (let i = 1; i < chunks.length; i++) {
    const tailOfPrevious = chunks[i - 1].slice(-40);
    assert.ok(chunks[i].includes(tailOfPrevious) || chunks[i - 1].includes(chunks[i].slice(0, 40)), `no overlap at chunk ${i}`);
  }
});

test("every sentence appears whole in at least one chunk", () => {
  const chunks = chunkText(longText, { size: 500, overlap: 100 });
  for (let i = 0; i < 60; i++) {
    assert.ok(chunks.some((c) => c.includes(sentence(i))), `sentence ${i} was lost or cut in half`);
  }
});

test("text with no spaces or punctuation still finishes (no endless loop)", () => {
  const chunks = chunkText("a".repeat(5000), { size: 1000, overlap: 200 });
  assert.ok(chunks.length >= 5 && chunks.length < 20);
});

test("empty or tiny text gives no chunks", () => {
  assert.deepEqual(chunkText(""), []);
  assert.deepEqual(chunkText("hi"), []);
});

test("the PDF reader returns the text of each page, with page numbers", async () => {
  const pdf = textPdf(["Cats sleep a lot during the day.", "Dogs enjoy long walks in the park."]);
  const { pageCount, pages } = await extractPages(pdf);
  assert.equal(pageCount, 2);
  assert.equal(pages[0].page, 1);
  assert.match(pages[0].text, /Cats sleep/);
  assert.equal(pages[1].page, 2);
  assert.match(pages[1].text, /Dogs enjoy/);
});

test("a PDF with no text gives empty pages instead of crashing", async () => {
  const { pages } = await extractPages(textPdf(["", ""]));
  assert.ok(pages.every((p) => p.text === ""));
});
