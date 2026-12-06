// server/src/services/pdfText.js -- read the text out of a PDF, one page at a time

const path = require("node:path");

// pdf.js is an "ES module", so a CommonJS file loads it with import(). Loaded once, then reused.
let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjsPromise;
}

const FONT_DIR = path.join(__dirname, "../../node_modules/pdfjs-dist/standard_fonts/").replace(/\\/g, "/");

// Tidy up the messy spacing PDFs produce
function clean(text) {
  return text
    .replace(/[ \t ]+/g, " ")        // runs of spaces -> one space
    .replace(/ ?\n ?/g, "\n")             // spaces around line breaks
    .replace(/\n{3,}/g, "\n\n")           // many blank lines -> one blank line
    .trim();
}

// Returns { pageCount, pages: [{ page: 1, text: "..." }, ...] }   (page numbers start at 1)
async function extractPages(buffer) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    standardFontDataUrl: FONT_DIR,
    verbosity: 0,                           // keep the terminal quiet about harmless font warnings
  });

  const pdf = await task.promise;
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      // Each item is a piece of text; hasEOL says "a line break follows"
      const raw = content.items.map((item) => item.str + (item.hasEOL ? "\n" : " ")).join("");
      pages.push({ page: n, text: clean(raw) });
      page.cleanup();
    }
    return { pageCount: pdf.numPages, pages };
  } finally {
    await task.destroy();
  }
}

module.exports = { extractPages };
