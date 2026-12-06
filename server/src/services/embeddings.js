// server/src/services/embeddings.js
// Turns text into embeddings (lists of numbers that capture meaning) using Google Gemini.
// The ONLY file that talks to the embeddings service, so switching provider later means editing just this.

const MODEL = process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const DIMENSIONS = Number(process.env.EMBED_DIMENSIONS) || 768;   // must match the vector index (see scripts/createVectorIndex.js)
const BATCH_SIZE = 50;                                            // texts per request
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One request for up to BATCH_SIZE texts. taskType tells Gemini whether the text is a stored passage or a question.
async function requestBatch(texts, taskType, attempt = 0) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is missing in server/.env");

  const res = await fetch(`${BASE_URL}/${MODEL}:batchEmbedContents`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: DIMENSIONS,
      })),
    }),
  });

  // Too many requests (429) or a hiccup on Google's side (5xx): wait a little and try again
  if ((res.status === 429 || res.status >= 500) && attempt < 5) {
    await sleep(2000 * 2 ** attempt);              // 2s, 4s, 8s, 16s, 32s
    return requestBatch(texts, taskType, attempt + 1);
  }

  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json()).error?.message || "";
    } catch {
      /* not JSON */
    }
    throw new Error(`Gemini embeddings failed (HTTP ${res.status}) ${detail}`.trim());
  }

  const data = await res.json();
  return data.embeddings.map((e) => e.values);
}

// Embed passages from documents (many at once). Returns one vector per text, in the same order.
async function embedDocuments(texts, onProgress) {
  const vectors = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    vectors.push(...(await requestBatch(batch, "RETRIEVAL_DOCUMENT")));
    if (onProgress) await onProgress(Math.min(i + BATCH_SIZE, texts.length), texts.length);
  }
  return vectors;
}

// Embed one user question
async function embedQuery(text) {
  const [vector] = await requestBatch([text], "RETRIEVAL_QUERY");
  return vector;
}

module.exports = { embedDocuments, embedQuery, DIMENSIONS, MODEL };
