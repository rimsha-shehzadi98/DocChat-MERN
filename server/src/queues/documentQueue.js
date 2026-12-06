// server/src/queues/documentQueue.js
// The to-do list for document processing. Express ADDS jobs here; the worker TAKES them.

const { Queue } = require("bullmq");
const { redisOptions } = require("../config/redis");

const QUEUE_NAME = "documents";

// How the worker should treat each job
const JOB_OPTIONS = {
  attempts: 3,                                  // try up to 3 times if it fails
  backoff: { type: "exponential", delay: 3000 },// wait 3s, then 6s, between tries
  removeOnComplete: true,                       // finished jobs are not kept
  removeOnFail: { count: 200 },                 // keep the last 200 failures to look at
};

let queue = null;
let lastLogged = 0;

function getQueue() {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      // enableOfflineQueue: false = if Redis is down, fail straight away instead of waiting forever
      connection: redisOptions({ enableOfflineQueue: false }),
      defaultJobOptions: JOB_OPTIONS,
    });
    // Without an "error" listener a Redis outage would crash the whole API
    queue.on("error", (err) => {
      if (Date.now() - lastLogged > 30_000) {
        lastLogged = Date.now();
        console.error("Redis problem (is Memurai/Redis running?):", err.message);
      }
    });
  }
  return queue;
}

// Give up on a Redis call that takes too long, so an upload never hangs because Redis is down
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Redis did not answer in time")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Add "please process this document" to the list.
// jobId = the document id, so the same document can never be queued twice at the same time.
async function enqueueDocument(documentId) {
  const id = String(documentId);
  return withTimeout(getQueue().add("process", { documentId: id }, { jobId: id }), 2500);
}

// Forget an old (failed) job for this document, so it can be queued again
async function clearJob(documentId) {
  const old = await withTimeout(getQueue().getJob(String(documentId)), 2500);
  if (old) await old.remove();
}

module.exports = { QUEUE_NAME, JOB_OPTIONS, enqueueDocument, clearJob };
