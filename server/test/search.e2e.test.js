// server/test/search.e2e.test.js -- the WHOLE pipeline, for real:
//   upload -> queue -> worker -> read PDF -> chunks -> Gemini embeddings -> vector search -> company separation
//
// It needs everything running: API (npm run dev), worker (npm run worker), Redis, Gemini key, vector index.
// So it only runs when you ask:   $env:RUN_E2E = "1"; npm test

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { call, makeTenant, pdfForm, textPdf } = require("./helpers");

const skip = process.env.RUN_E2E ? false : "set RUN_E2E=1 to run (needs API + worker + Redis + Gemini + vector index)";

async function upload(tenant, name, pages) {
  const r = await call("/api/documents", { method: "POST", token: tenant.token, orgId: tenant.orgId, body: pdfForm(name, textPdf(pages)) });
  assert.equal(r.status, 201);
  return r.body;
}

// Wait until the worker has finished (ready or failed)
async function waitDone(tenant, id, seconds = 90) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const list = await call("/api/documents", { token: tenant.token, orgId: tenant.orgId });
    const doc = list.body.find((d) => d._id === id);
    if (doc && (doc.status === "ready" || doc.status === "failed")) return doc;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("timed out waiting for the worker (is `npm run worker` running?)");
}

const search = (tenant, query) =>
  call("/api/search", { method: "POST", token: tenant.token, orgId: tenant.orgId, body: { query } });

describe("search pipeline", { skip }, () => {
  let acme, globex, acmeDoc, globexDoc;

  before(async () => {
    acme = await makeTenant("e2e-acme");
    globex = await makeTenant("e2e-globex");
    const a = await upload(acme, "acme-policy.pdf", [
      "Contractors receive five sick days per year.",
      "Refunds on annual plans are allowed within thirty days of purchase.",
    ]);
    const g = await upload(globex, "globex-it.pdf", [
      "The VPN must be enabled before accessing the company intranet.",
      "Salary bands for engineers range from level three to level five.",
    ]);
    acmeDoc = await waitDone(acme, a._id);
    globexDoc = await waitDone(globex, g._id);
  });

  after(async () => {
    for (const [t, d] of [[acme, acmeDoc], [globex, globexDoc]]) {
      if (t && d) await call(`/api/documents/${d._id}`, { method: "DELETE", token: t.token, orgId: t.orgId });
    }
  });

  test("documents finish as ready, with page and chunk counts", () => {
    for (const d of [acmeDoc, globexDoc]) {
      assert.equal(d.status, "ready", d.errorMessage);
      assert.equal(d.pageCount, 2);
      assert.equal(d.chunkCount, 2);
    }
  });

  test("a question finds the right page", async () => {
    const r = await search(acme, "How many sick days do contractors get?");
    assert.equal(r.status, 200);
    assert.equal(r.body.results[0].title, "acme-policy.pdf");
    assert.equal(r.body.results[0].page, 1);
    assert.match(r.body.results[0].text, /sick days/);
  });

  test("it finds the other page of the same file for a different question", async () => {
    const r = await search(acme, "Can I get my money back on a yearly subscription?");
    assert.equal(r.body.results[0].page, 2);
  });

  test("a company only ever gets results from its own documents", async () => {
    // Acme asks about something that only exists in Globex's file
    const r = await search(acme, "Do I need a VPN to reach the intranet?");
    assert.equal(r.status, 200);
    for (const hit of r.body.results) {
      assert.equal(hit.title, "acme-policy.pdf");
      assert.doesNotMatch(hit.text, /VPN/);
    }
    // ...and the other way round
    const g = await search(globex, "How many sick days do contractors get?");
    for (const hit of g.body.results) {
      assert.equal(hit.title, "globex-it.pdf");
      assert.doesNotMatch(hit.text, /sick days/);
    }
  });

  test("the other company's own question still works", async () => {
    const r = await search(globex, "Do I need a VPN to reach the intranet?");
    assert.equal(r.body.results[0].title, "globex-it.pdf");
    assert.equal(r.body.results[0].page, 1);
  });

  test("an empty question is rejected, and no login is rejected", async () => {
    assert.equal((await search(acme, "   ")).status, 400);
    const anon = await call("/api/search", { method: "POST", orgId: acme.orgId, body: { query: "hi" } });
    assert.equal(anon.status, 401);
  });

  test("a PDF with no text ends as failed with a clear message (and is not retried forever)", async () => {
    const doc = await upload(acme, "scanned.pdf", ["", ""]);
    const done = await waitDone(acme, doc._id, 30);
    assert.equal(done.status, "failed");
    assert.match(done.errorMessage, /No readable text/);
    await call(`/api/documents/${doc._id}`, { method: "DELETE", token: acme.token, orgId: acme.orgId });
  });

  test("deleting a document also removes it from search", async () => {
    const doc = await upload(acme, "temp.pdf", ["The office wifi password changes every Monday morning."]);
    await waitDone(acme, doc._id);
    let r = await search(acme, "when does the wifi password change?");
    assert.ok(r.body.results.some((h) => h.title === "temp.pdf"));
    await call(`/api/documents/${doc._id}`, { method: "DELETE", token: acme.token, orgId: acme.orgId });
    r = await search(acme, "when does the wifi password change?");
    assert.ok(!r.body.results.some((h) => h.title === "temp.pdf"));
  });
});
