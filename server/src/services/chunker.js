// server/src/services/chunker.js -- cut a page's text into small overlapping pieces ("chunks")
//
// Why small? A question is about one idea, so we want to match it to a paragraph, not a whole page.
// Why overlap? A sentence cut in half loses its meaning. Repeating the last ~200 characters at the start
// of the next chunk means an idea sitting on a boundary still appears whole in at least one chunk.

const DEFAULTS = { size: 1000, overlap: 200, min: 20 };

function chunkText(text, options = {}) {
  const { size, overlap, min } = { ...DEFAULTS, ...options };
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + size, text.length);

    // Prefer to stop at the end of a paragraph, line or sentence, looking in the last 40% of the chunk
    if (end < text.length) {
      const from = start + Math.floor(size * 0.6);
      const window = text.slice(from, end);
      const cut = Math.max(
        window.lastIndexOf("\n\n"),
        window.lastIndexOf(". "),
        window.lastIndexOf("? "),
        window.lastIndexOf("! "),
        window.lastIndexOf("\n")
      );
      if (cut > 0) end = from + cut + 1;
    }

    const piece = text.slice(start, end).trim();
    if (piece.length >= min) chunks.push(piece);

    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);    // step forward, but always make progress
  }

  return chunks;
}

module.exports = { chunkText, DEFAULTS };
