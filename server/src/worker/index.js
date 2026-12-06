// server/src/worker/index.js -- the background worker. A SEPARATE program from the API.
// Start it with:  npm run worker      (the API keeps running with:  npm run dev)

const dns = require("node:dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();
const { Worker } = require("bullmq");
const connectDB = require("../config/db");
const { redisOptions } = require("../config/redis");
const { QUEUE_NAME, enqueueDocument } = require("../queues/documentQueue");
const Document = require("../models/Document");
const processDocument = require("../jobs/processDocument");

async function main() {
  await connectDB();

  const worker = new Worker(QUEUE_NAME, processDocument, {
    // A worker waits on Redis for new jobs, so it must never give up on a slow answer
    connection: redisOptions({ maxRetriesPerRequest: null }),
    concurrency: 2,                                  // handle two documents at the same time
  });

  worker.on("ready", () => console.log("Worker ready, waiting for documents..."));
  worker.on("active", (job) => console.log(`Processing document ${job.data.documentId}`));
  worker.on("completed", (job) => console.log(`Finished document ${job.data.documentId}`));
  worker.on("failed", (job, err) =>
    console.error(`Failed document ${job?.data?.documentId} (try ${job?.attemptsMade}): ${err.message}`)
  );
  worker.on("error", (err) => console.error("Worker/Redis problem:", err.message));

  // Catch-up: documents uploaded while the worker (or Redis) was off are still waiting. Queue them now.
  // jobId = document id, so documents that are already queued are not added twice.
  const waiting = await Document.find({ status: { $in: ["uploaded", "processing"] } }).select("_id");
  for (const doc of waiting) {
    try {
      await enqueueDocument(doc._id);
    } catch (err) {
      console.error(`Could not queue ${doc._id}: ${err.message}`);
    }
  }
  if (waiting.length) console.log(`Re-queued ${waiting.length} waiting document(s)`);

  // Ctrl+C: finish the current job before stopping
  async function shutdown() {
    console.log("Worker stopping...");
    await worker.close();
    process.exit(0);
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Worker crashed on start:", err.message);
  process.exit(1);
});
