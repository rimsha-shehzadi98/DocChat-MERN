const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

// server/src/index.js  -- the entry point of your Express API

require("dotenv").config();          // load variables from the .env file
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const authRoutes = require("./routes/auth");
const orgRoutes = require("./routes/orgs");
const noteRoutes = require("./routes/notes");

const app = express();               // create the app (the "kitchen manager")
const PORT = process.env.PORT || 4000;

// CORS: browsers block a page on one address (React, port 5173) from calling
// another address (Express, port 4000) unless the server explicitly allows it.
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));

// Middleware: lets Express read JSON sent in a request body (req.body)
app.use(express.json());

// Logging middleware: runs for every request, then passes control on with next()
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// All auth routes live under /api/auth
app.use("/api/auth", authRoutes);

app.get("/", (req, res) => {
  res.send("DocChat API is running");
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Companies and their notes. Notes are protected: login + org membership required.
app.use("/api/orgs", orgRoutes);
app.use("/api/notes", noteRoutes);

// Connect to the database first, and only then start accepting requests
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
});
