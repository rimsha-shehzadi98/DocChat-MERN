// server/src/routes/documents.js -- upload, list and delete PDFs for the active company

const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const Document = require("../models/Document");
const storage = require("../services/storage");
const requireLogin = require("../middleware/requireLogin");
const { requireOrgMember } = require("../middleware/requireOrgMember");

const router = express.Router();
const MAX_MB = Number(process.env.UPLOAD_MAX_MB) || 20;

// Multer reads the uploaded file out of the request. We keep it in memory first,
// check it, then hand it to the storage service.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const looksLikePdf = file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf");
    if (!looksLikePdf) {
      const err = new Error("only PDF files are allowed");
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// Everything below needs: logged in + member of the org. Checked BEFORE the file is read.
router.use(requireLogin, requireOrgMember);

// What the browser is allowed to see about a document (never storageKey)
const PUBLIC_FIELDS = "title size status pageCount errorMessage uploadedBy createdAt";

// GET /api/documents -> this company's documents, newest first
router.get("/", async (req, res) => {
  const docs = await Document.find({ orgId: req.org.id }).sort({ createdAt: -1 }).select(PUBLIC_FIELDS);
  res.json(docs);
});

// GET /api/documents/:id/file -> the PDF itself, so the browser can show it
router.get("/:id/file", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "document not found" });
  }
  // Filtered by orgId, so another company's document id is simply "not found"
  const doc = await Document.findOne({ _id: req.params.id, orgId: req.org.id });
  if (!doc) {
    return res.status(404).json({ error: "document not found" });
  }

  let bytes;
  try {
    bytes = await storage.read(doc.storageKey);
  } catch {
    return res.status(404).json({ error: "the file is missing from storage" });
  }

  res.set({
    "Content-Type": "application/pdf",
    // "inline" = show it in the browser's PDF viewer instead of forcing a download
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.title)}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=0",
  });
  res.send(bytes);
});

// POST /api/documents   multipart form, field name "file"
router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'a PDF is required (form field name: "file")' });
  }

  // A real PDF always starts with "%PDF-". The file name and type can be faked, the first bytes can't.
  if (req.file.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return res.status(400).json({ error: "this file is not a valid PDF" });
  }

  const storageKey = await storage.save(req.org.id, req.file.originalname, req.file.buffer);

  try {
    const doc = await Document.create({
      orgId: req.org.id,
      uploadedBy: req.user.id,
      title: req.file.originalname,
      storageKey,
      size: req.file.size,
    });
    // Stage 6 part B will add the job to the queue here.
    res.status(201).json(await Document.findById(doc._id).select(PUBLIC_FIELDS));
  } catch (err) {
    await storage.remove(storageKey);     // don't leave an orphan file if saving the record failed
    throw err;
  }
});

// DELETE /api/documents/:id -> admins can delete any; members only their own
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "document not found" });
  }
  const doc = await Document.findOne({ _id: req.params.id, orgId: req.org.id });
  if (!doc) {
    return res.status(404).json({ error: "document not found" });
  }
  if (req.org.role !== "admin" && String(doc.uploadedBy) !== String(req.user.id)) {
    return res.status(403).json({ error: "only an admin or the uploader can delete this document" });
  }

  await storage.remove(doc.storageKey);
  await doc.deleteOne();
  res.status(204).send();
});

module.exports = router;
