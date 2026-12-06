// server/src/routes/notes.js
// Every route here requires: logged in + member of the org. Every query filters by that org.

const express = require("express");
const mongoose = require("mongoose");
const Note = require("../models/Note");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember } = require("../middleware/requireOrgMember");

const router = express.Router();

// Applies to every route below
router.use(requireLogin, requireOrgMember);

// GET /api/notes -> only this org's notes
router.get("/", async (req, res) => {
  const notes = await Note.find({ orgId: req.org.id });
  res.json(notes);
});

// GET /api/notes/:id -> one note, but only if it belongs to this org
router.get("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "note not found" });
  }
  const note = await Note.findOne({ _id: req.params.id, orgId: req.org.id });
  if (!note) {
    // Same answer whether it doesn't exist or belongs to another org: we reveal nothing
    return res.status(404).json({ error: "note not found" });
  }
  res.json(note);
});

// POST /api/notes -> create a note inside this org
router.post("/", async (req, res) => {
  const { text } = req.body;
  if (!text) {
    return res.status(400).json({ error: "text is required" });
  }
  const note = await Note.create({ text, orgId: req.org.id });
  res.status(201).json(note);
});

// DELETE /api/notes/:id -> only this org's notes can be deleted
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "note not found" });
  }
  const note = await Note.findOneAndDelete({ _id: req.params.id, orgId: req.org.id });
  if (!note) {
    return res.status(404).json({ error: "note not found" });
  }
  res.status(204).send();
});

module.exports = router;
