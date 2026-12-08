// server/src/services/gemini.js
// Talks to Google's Gemini models to WRITE answers. (embeddings.js is the one that turns text into numbers.)
// The only file that knows Gemini's chat API, so switching provider later means editing just this.

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Tried in this order. If the first is busy (503) or unavailable, the next one is used automatically.
const MODELS = (process.env.GEMINI_CHAT_MODELS || "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-latest")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const BUSY = new Set([429, 500, 502, 503, 504]);       // worth waiting and trying again
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class GeminiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
  }
}

// Gemini streams its reply as "server-sent events": blocks of text separated by a blank line, each starting
// with "data: " and holding JSON. Takes the text received so far, returns the answer text found in complete
// blocks, plus the unfinished remainder to keep for the next chunk.
function parseSse(buffer) {
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop();                           // the last piece may be cut off: keep it for later
  const texts = [];
  for (const block of blocks) {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("");
    if (!data) continue;
    try {
      const parts = JSON.parse(data).candidates?.[0]?.content?.parts || [];
      const text = parts.filter((p) => !p.thought).map((p) => p.text || "").join("");   // skip the model's private "thinking"
      if (text) texts.push(text);
    } catch {
      /* a block that is not JSON: ignore it */
    }
  }
  return { texts, rest };
}

function friendly(status) {
  if (status === 401 || status === 403) return "The AI service rejected the API key. Check GEMINI_API_KEY in server/.env.";
  if (status === 429 || status === 503) return "The AI service is busy right now. Please try again in a moment.";
  return "The AI service could not answer right now. Please try again.";
}

// Stream an answer, piece by piece:   for await (const text of streamText({ system, contents })) { ... }
async function* streamText({ system, contents, maxOutputTokens = 800, signal }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is missing in server/.env", 500);

  const payload = {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    generationConfig: { temperature: 0.1, maxOutputTokens },   // low temperature = stick to the sources, don't improvise
  };

  let lastStatus = 503;
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(`${BASE_URL}/${model}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      });

      if (!res.ok) {
        lastStatus = res.status;
        if (BUSY.has(res.status) && attempt === 0) {
          await sleep(900);                              // busy: one more try with the same model
          continue;
        }
        break;                                           // still busy, or this model is unavailable: next model
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { texts, rest } = parseSse(buffer);
          buffer = rest;
          for (const text of texts) yield text;
        }
        const tail = parseSse(buffer + "\n\n");          // anything left when the stream ended
        for (const text of tail.texts) yield text;
      } finally {
        reader.cancel().catch(() => {});                 // stop downloading if the caller stopped early
      }
      return;
    }
  }
  throw new GeminiError(friendly(lastStatus), lastStatus);
}

// Wait for the whole answer instead of streaming it (used for short helper calls)
async function generateText(options) {
  let out = "";
  for await (const text of streamText(options)) out += text;
  return out.trim();
}

module.exports = { streamText, generateText, parseSse, GeminiError, MODELS };
