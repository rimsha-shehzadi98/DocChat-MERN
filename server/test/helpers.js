// server/test/helpers.js -- shared by the API tests (not a test itself)

const assert = require("node:assert/strict");

const BASE = process.env.TEST_API_URL || "http://localhost:4000";
const run = Date.now();

// Call the API. `body` can be a plain object (sent as JSON) or a FormData (sent as a file upload).
async function call(path, { method = "GET", body, token, orgId } = {}) {
  const headers = {};
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body && !isForm) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orgId) headers["X-Org-Id"] = orgId;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Create a user and their own company
async function makeTenant(label) {
  const email = `test-${label}-${run}@example.com`;
  const reg = await call("/api/auth/register", {
    method: "POST",
    body: { name: `User ${label}`, email, password: "password123" },
  });
  assert.equal(reg.status, 201);
  const org = await call("/api/orgs", { method: "POST", token: reg.body.token, body: { name: `Company ${label}` } });
  assert.equal(org.status, 201);
  return { token: reg.body.token, orgId: org.body.id, userId: reg.body.user.id };
}

// The smallest thing that is still recognised as a PDF: it starts with "%PDF-"
function tinyPdf() {
  return Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
}

function pdfForm(name = "handbook.pdf", bytes = tinyPdf(), type = "application/pdf") {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), name);
  return form;
}

module.exports = { BASE, call, makeTenant, pdfForm, tinyPdf };
