// server/test/tenancy.test.js
// Proves that two companies cannot see or change each other's data.
// Needs the server running:  npm run dev   (then in another terminal: npm test)

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.TEST_API_URL || "http://localhost:4000";
const run = Date.now();

// Small helper: call the API and return { status, body }
async function call(path, { method = "GET", body, token, orgId } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orgId) headers["X-Org-Id"] = orgId;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Create a user, log in, and create their own company
async function makeTenant(label) {
  const email = `tenancy-${label}-${run}@example.com`;
  const reg = await call("/api/auth/register", {
    method: "POST",
    body: { name: `User ${label}`, email, password: "password123" },
  });
  assert.equal(reg.status, 201);
  const org = await call("/api/orgs", { method: "POST", token: reg.body.token, body: { name: `Company ${label}` } });
  assert.equal(org.status, 201);
  return { token: reg.body.token, orgId: org.body.id };
}

let acme, globex, acmeNote;

before(async () => {
  acme = await makeTenant("acme");
  globex = await makeTenant("globex");
  const created = await call("/api/notes", {
    method: "POST", token: acme.token, orgId: acme.orgId, body: { text: "acme secret salary data" },
  });
  assert.equal(created.status, 201);
  acmeNote = created.body;
});

test("a member can see their own company's note", async () => {
  const r = await call("/api/notes", { token: acme.token, orgId: acme.orgId });
  assert.equal(r.status, 200);
  assert.ok(r.body.some((n) => n._id === acmeNote._id));
});

test("the other company's list does not contain it", async () => {
  const r = await call("/api/notes", { token: globex.token, orgId: globex.orgId });
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 0);
});

test("the other company cannot read it by id", async () => {
  const r = await call(`/api/notes/${acmeNote._id}`, { token: globex.token, orgId: globex.orgId });
  assert.equal(r.status, 404);
});

test("the other company cannot delete it by id", async () => {
  const r = await call(`/api/notes/${acmeNote._id}`, { method: "DELETE", token: globex.token, orgId: globex.orgId });
  assert.equal(r.status, 404);
  // ...and it still exists for its owner
  const still = await call(`/api/notes/${acmeNote._id}`, { token: acme.token, orgId: acme.orgId });
  assert.equal(still.status, 200);
});

test("a user cannot pretend to be in another company by sending its id", async () => {
  // globex's user puts ACME's org id in the header
  const r = await call("/api/notes", { token: globex.token, orgId: acme.orgId });
  assert.equal(r.status, 403);
});

test("no login means no access", async () => {
  const r = await call("/api/notes", { orgId: acme.orgId });
  assert.equal(r.status, 401);
});

test("missing org header is rejected", async () => {
  const r = await call("/api/notes", { token: acme.token });
  assert.equal(r.status, 400);
});
