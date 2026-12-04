// server/src/config/db.js -- connects Express to MongoDB

const mongoose = require("mongoose");

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error("MONGODB_URI is missing. Add it to server/.env");
    process.exit(1);               // stop the server: it can't work without a database
  }

  await mongoose.connect(uri);
  console.log("MongoDB connected");
}

module.exports = connectDB;
