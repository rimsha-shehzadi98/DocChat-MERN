// server/scripts/createVectorIndex.js
// One-time setup: tells MongoDB Atlas to build the "vector index" that makes similarity search fast.
// Run it with:   npm run create-index        (safe to run again: it does nothing if the index exists)

const dns = require("node:dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Chunk = require("../src/models/Chunk");
const { DIMENSIONS } = require("../src/services/embeddings");

const { INDEX_NAME } = require("../src/config/search");

const definition = {
  fields: [
    // The embedding numbers, and how to measure "closeness"
    { type: "vector", path: "embedding", numDimensions: DIMENSIONS, similarity: "cosine" },
    // Fields we are allowed to filter on during a search
    { type: "filter", path: "orgId" },
    { type: "filter", path: "documentId" },
  ],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  await connectDB();
  await Chunk.createCollection().catch(() => {});          // the collection must exist first (ignore "already exists")

  const existing = await Chunk.collection.listSearchIndexes(INDEX_NAME).toArray();
  if (existing.length > 0) {
    console.log(`Index "${INDEX_NAME}" already exists (status: ${existing[0].status}).`);
  } else {
    await Chunk.collection.createSearchIndex({ name: INDEX_NAME, type: "vectorSearch", definition });
    console.log(`Creating index "${INDEX_NAME}" (${DIMENSIONS} dimensions, cosine)...`);
  }

  // Building takes a minute or two. Wait until it can be queried.
  for (let i = 0; i < 40; i++) {
    const [index] = await Chunk.collection.listSearchIndexes(INDEX_NAME).toArray();
    if (index?.queryable) {
      console.log("Index is ready. Search can be used now.");
      return;
    }
    console.log(`  waiting... (status: ${index?.status || "pending"})`);
    await sleep(5000);
  }
  console.log("Still building. Check Atlas > your cluster > Atlas Search, then try again in a minute.");
}

main()
  .catch((err) => {
    console.error("\nCould not create the index:", err.message);
    console.error("If this says 'not authorized', create it by hand: Atlas > Atlas Search > Create Search Index > JSON editor.");
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
