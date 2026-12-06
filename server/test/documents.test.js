// server/test/documents.test.js -- upload rules and company separation for documents
// Needs the server running (npm run dev), then in another terminal: npm test

const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { BASE, call, makeTenant, pdfForm, tinyPdf } = require("./helpers");

let acme, globex, doc;

before(async () => {
  acme = await makeTenant("docs-acme");
  globex = await makeTenant("docs-globex");
  const up = await call("/api/documents", { method: "POST", token: acme.token, orgId: acme.orgId, body: pdfForm() });
  assert.equal(up.status, 201);
  doc = up.body;
});

test("a PDF uploads and starts as 'uploaded'", () => {
  assert.equal(doc.title, "handbook.pdf");
  assert.equal(doc.status, "uploaded");
  assert.ok(doc.size > 0);
});

test("the server never reveals where the file is stored", () => {
  assert.equal(doc.storageKey, undefined);
});

test("the owner sees it in their list", async () => {
  const r = await call("/api/documents", { token: acme.token, orgId: acme.orgId });
  assert.equal(r.status, 200);
  assert.ok(r.body.some((d) => d._id === doc._id));
});

test("the other company's list is empty", async () => {
  const r = await call("/api/documents", { token: globex.token, orgId: globex.orgId });
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 0);
});

test("the other company cannot delete it", async () => {
  const r = await call(`/api/documents/${doc._id}`, { method: "DELETE", token: globex.token, orgId: globex.orgId });
  assert.equal(r.status, 404);
});

test("a text file renamed to .pdf is rejected", async () => {
  const fake = pdfForm("evil.pdf", Buffer.from("just some text, not a pdf"));
  const r = await call("/api/documents", { method: "POST", token: acme.token, orgId: acme.orgId, body: fake });
  assert.equal(r.status, 400);
});

test("a non-PDF file type is rejected", async () => {
  const png = pdfForm("photo.png", Buffer.from("x"), "image/png");
  const r = await call("/api/documents", { method: "POST", token: acme.token, orgId: acme.orgId, body: png });
  assert.equal(r.status, 400);
});

test("upload without a file is rejected", async () => {
  const r = await call("/api/documents", { method: "POST", token: acme.token, orgId: acme.orgId, body: new FormData() });
  assert.equal(r.status, 400);
});

test("a file over the size limit is rejected with a clear message", async () => {
  const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(21 * 1024 * 1024)]); // just over 20 MB
  const r = await call("/api/documents", { method: "POST", token: acme.token, orgId: acme.orgId, body: pdfForm("big.pdf", big) });
  assert.equal(r.status, 413);
  assert.match(r.body.error, /too large/);
});

test("upload without login is rejected", async () => {
  const r = await call("/api/documents", { method: "POST", orgId: acme.orgId, body: pdfForm() });
  assert.equal(r.status, 401);
});

test("the owner can open the file and gets the same bytes back", async () => {
  const res = await fetch(`${BASE}/api/documents/${doc._id}/file`, {
    headers: { Authorization: `Bearer ${acme.token}`, "X-Org-Id": acme.orgId },
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.match(res.headers.get("content-disposition"), /^inline/);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.ok(bytes.equals(tinyPdf()));
});

test("the other company cannot open the file", async () => {
  const res = await fetch(`${BASE}/api/documents/${doc._id}/file`, {
    headers: { Authorization: `Bearer ${globex.token}`, "X-Org-Id": globex.orgId },
  });
  assert.equal(res.status, 404);
});

test("opening a file without login is rejected", async () => {
  const res = await fetch(`${BASE}/api/documents/${doc._id}/file`, { headers: { "X-Org-Id": acme.orgId } });
  assert.equal(res.status, 401);
});

test("the owner can delete it, and then it is gone", async () => {
  const del = await call(`/api/documents/${doc._id}`, { method: "DELETE", token: acme.token, orgId: acme.orgId });
  assert.equal(del.status, 204);
  const list = await call("/api/documents", { token: acme.token, orgId: acme.orgId });
  assert.ok(!list.body.some((d) => d._id === doc._id));
});
