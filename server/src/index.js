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
const documentRoutes = require("./routes/documents");
const searchRoutes = require("./routes/search");
const chatRoutes = require("./routes/chat");
const memberRoutes = require("./routes/members");
const inviteRoutes = require("./routes/invites");
const invitationRoutes = require("./routes/invitations");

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
app.use("/api/documents", documentRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/members", memberRoutes);          // who is in my company
app.use("/api/invites", inviteRoutes);          // admins: invite people
app.use("/api/invitations", invitationRoutes);  // invited people: open and accept an invitation

// Error handler: any error thrown in a route ends up here and becomes a clean JSON reply.
// (Express recognises it as an error handler because it has FOUR parameters.)
app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: `file is too large (max ${Number(process.env.UPLOAD_MAX_MB) || 20} MB)` });
  }
  if (err.name === "MulterError") {
    return res.status(400).json({ error: err.message });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);           // real bugs go to the terminal
  res.status(status).json({ error: status >= 500 ? "something went wrong on the server" : err.message });
});

// Connect to the database first, and only then start accepting requests
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
});
