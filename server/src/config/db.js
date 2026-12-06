// server/src/config/db.js -- connects Express to MongoDB

const mongoose = require("mongoose");

const MAX_ATTEMPTS = 4;
const WAIT_MS = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Collect every message inside the error, so we can recognise the real cause
function errorText(err) {
  const inner = err.reason?.servers
    ? [...err.reason.servers.values()].map((s) => s.error?.message)
    : [];
  return JSON.stringify([err.message, err.code, ...inner]);
}

// DNS problems are usually a brief network hiccup, so these are worth retrying
function isDnsProblem(text) {
  return ["querySrv", "queryTxt", "ESERVFAIL", "ECONNREFUSED", "ENOTFOUND", "ETIMEOUT", "EAI_AGAIN"].some((w) =>
    text.includes(w)
  );
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error("MONGODB_URI is missing. Add it to server/.env");
    process.exit(1);               // stop the server: it can't work without a database
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      // Give up after 10 seconds instead of 30, so problems show up quickly
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
      console.log("MongoDB connected");
      return;
    } catch (err) {
      const text = errorText(err);

      // Print ONE readable message instead of a huge object dump
      console.error("\nCannot connect to MongoDB.");
      if (text.includes("tlsv1 alert internal error")) {
        console.error("Cause: Atlas rejected your IP address.");
        console.error("Fix:   Atlas > Network Access > Add IP Address > Allow Access From Anywhere (0.0.0.0/0).");
        process.exit(1);           // retrying won't help
      }
      if (text.includes("bad auth") || text.includes("Authentication failed")) {
        console.error("Cause: wrong database username or password in MONGODB_URI.");
        process.exit(1);           // retrying won't help
      }

      if (isDnsProblem(text) && attempt < MAX_ATTEMPTS) {
        console.error(`Cause: temporary DNS problem on your network. Retrying (${attempt}/${MAX_ATTEMPTS - 1})...`);
        await sleep(WAIT_MS);
        continue;
      }

      console.error(
        isDnsProblem(text)
          ? "Cause: your network keeps failing to look up the Atlas address. Check your internet, VPN or DNS."
          : `Reason: ${err.message}`
      );
      process.exit(1);
    }
  }
}

module.exports = connectDB;
