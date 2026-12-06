// server/src/services/storage.js
// The ONLY place that knows where files are kept. Right now: a folder on this computer.
// When we deploy, we rewrite just this file to use S3 (same three functions), and nothing else changes.

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads"));

// Turn a storage key into a real path, and refuse anything that escapes the uploads folder
function toPath(key) {
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) {
    throw new Error("invalid storage key");
  }
  return full;
}

// Keep only safe characters from the user's file name
function safeName(name) {
  return path.basename(name).replace(/[^\w.\- ]+/g, "_").slice(0, 100);
}

// Save a file and return its key, e.g.  "66f1.../2026/3f2a...-handbook.pdf"
async function save(orgId, originalName, buffer) {
  const key = `${orgId}/${new Date().getFullYear()}/${crypto.randomUUID()}-${safeName(originalName)}`;
  const full = toPath(key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer);
  return key;
}

async function read(key) {
  return fs.readFile(toPath(key));
}

async function remove(key) {
  await fs.rm(toPath(key), { force: true });
}

module.exports = { save, read, remove };
