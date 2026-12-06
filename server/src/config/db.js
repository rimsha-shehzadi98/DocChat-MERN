// server/src/config/db.js -- connects Express to MongoDB

const mongoose = require("mongoose");

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error("MONGODB_URI is missing. Add it to server/.env");
    process.exit(1);               // stop the server: it can't work without a database
  }

  try {
    // Give up after 10 seconds instead of 30, so problems show up quickly
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
  } catch (err) {
    // Print ONE readable message instead of a huge object dump
    const text = JSON.stringify(err.reason?.servers ? [...err.reason.servers.values()].map((s) => s.error?.message) : err.message);

    console.error("\nCannot connect to MongoDB.");
    if (text.includes("tlsv1 alert internal error")) {
      console.error("Cause: Atlas rejected your IP address.");
      console.error("Fix:   Atlas > Network Access > Add IP Address > Allow Access From Anywhere (0.0.0.0/0).");
    } else if (text.includes("bad auth") || text.includes("Authentication failed")) {
      console.error("Cause: wrong database username or password in MONGODB_URI.");
    } else if (text.includes("querySrv") || text.includes("ENOTFOUND")) {
      console.error("Cause: DNS problem, your network can't look up the Atlas address.");
    } else {
      console.error("Reason:", err.message);
    }
    process.exit(1);
  }
}

module.exports = connectDB;
