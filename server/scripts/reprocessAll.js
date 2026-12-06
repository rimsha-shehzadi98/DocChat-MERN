// server/scripts/reprocessAll.js
// Sends documents through the worker again. Needed for files uploaded before real processing existed:
// they say "ready" but have no searchable chunks.
//
//   npm run reprocess          -> only documents with no chunks yet
//   npm run reprocess -- all   -> every document (for example after changing the chunk size)
//
// The worker (npm run worker) must be running to do the work.

const dns = require("node:dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Document = require("../src/models/Document");
const { enqueueDocument, clearJob } = require("../src/queues/documentQueue");

async function main() {
  await connectDB();

  const everything = process.argv.includes("all");
  const filter = everything ? {} : { $or: [{ chunkCount: { $exists: false } }, { chunkCount: 0 }] };
  const docs = await Document.find(filter).select("title status");

  if (docs.length === 0) {
    console.log("Nothing to reprocess. Every document already has chunks.");
    return;
  }

  for (const doc of docs) {
    await Document.updateOne({ _id: doc._id }, { status: "uploaded", $unset: { errorMessage: "" } });
    try {
      await clearJob(doc._id);              // forget any old finished/failed job with the same id
      await enqueueDocument(doc._id);
      console.log(`queued   ${doc.title}`);
    } catch (err) {
      console.log(`waiting  ${doc.title}  (could not reach Redis now; the worker queues it when it starts)`);
    }
  }
  console.log(`\n${docs.length} document(s) will be processed. Make sure \`npm run worker\` is running.`);
}

main()
  .catch((err) => {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
    process.exit();                         // close the Redis connection too
  });
