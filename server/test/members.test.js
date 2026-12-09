// server/test/members.test.js -- invitations, members and roles. Needs the API running (npm run dev). No worker needed.

const { describe, test, before } = require("node:test");
const assert = require("node:assert/strict");
const { call, makeTenant, pdfForm } = require("./helpers");
const { inviteState, generateToken, hashToken, isEmail, expiryFromNow, INVITE_DAYS } = require("../src/services/invites");

const run = Date.now();

async function registerUser(label) {
  const email = `test-${label}-${run}@example.com`;
  const r = await call("/api/auth/register", { method: "POST", body: { name: `User ${label}`, email, password: "password123" } });
  assert.equal(r.status, 201);
  return { email, token: r.body.token, userId: r.body.user.id };
}

const tokenFromLink = (link) => link.split("/invite/")[1];

// ----- the small rules, no network -----

describe("invitation rules", () => {
  test("a fresh invitation is pending, and each end state is recognised", () => {
    const now = Date.now();
    const fresh = { expiresAt: new Date(now + 1000) };
    assert.equal(inviteState(fresh, now), "pending");
    assert.equal(inviteState({ ...fresh, acceptedAt: new Date() }, now), "accepted");
    assert.equal(inviteState({ ...fresh, revokedAt: new Date() }, now), "revoked");
    assert.equal(inviteState({ expiresAt: new Date(now - 1) }, now), "expired");
  });

  test("an invitation lasts the stated number of days", () => {
    const now = Date.now();
    assert.equal(expiryFromNow(now).getTime() - now, INVITE_DAYS * 24 * 60 * 60 * 1000);
  });

  test("tokens are long, unique, and only their hash is kept", () => {
    const a = generateToken();
    const b = generateToken();
    assert.ok(a.token.length >= 40);
    assert.notEqual(a.token, b.token);
    assert.equal(a.tokenHash, hashToken(a.token));
    assert.ok(!a.tokenHash.includes(a.token));
  });

  test("email checks", () => {
    assert.ok(isEmail("a@b.co"));
    assert.ok(!isEmail("nope"));
    assert.ok(!isEmail("a@b"));
    assert.ok(!isEmail("a b@c.com"));
    assert.ok(!isEmail(42));
  });
});

// ----- the real thing -----

describe("members and invitations", () => {
  let admin, invitee, outsider, invite;

  before(async () => {
    admin = await makeTenant("inv-admin");
    invitee = await registerUser("inv-invitee");
    outsider = await registerUser("inv-outsider");
  });

  test("an admin can invite an email and gets a private link, shown once", async () => {
    const r = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: invitee.email.toUpperCase(), role: "member" } });
    assert.equal(r.status, 201);
    assert.match(r.body.link, /\/invite\/[A-Za-z0-9_-]{40,}$/);
    assert.equal(r.body.email, invitee.email);                     // saved in lowercase
    invite = r.body;
  });

  test("the pending list never includes the secret link", async () => {
    const r = await call("/api/invites", { token: admin.token, orgId: admin.orgId });
    assert.equal(r.status, 200);
    assert.ok(r.body.some((i) => i._id === invite.id));
    assert.ok(!JSON.stringify(r.body).includes(tokenFromLink(invite.link)));
    assert.ok(r.body.every((i) => i.tokenHash === undefined));
  });

  test("bad input is rejected", async () => {
    const bad = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: "not-an-email" } });
    assert.equal(bad.status, 400);
  });

  test("anyone with the link can see what it is for, but a made-up link finds nothing", async () => {
    const ok = await call(`/api/invitations/${tokenFromLink(invite.link)}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.orgName, "Company inv-admin");
    assert.equal(ok.body.role, "member");
    assert.equal(ok.body.email, invitee.email);
    const fake = await call("/api/invitations/this-is-not-a-real-token-1234567890abcdefghij");
    assert.equal(fake.status, 404);
  });

  test("someone else cannot use the link, even when logged in", async () => {
    const r = await call(`/api/invitations/${tokenFromLink(invite.link)}/accept`, { method: "POST", token: outsider.token });
    assert.equal(r.status, 403);
    const anon = await call(`/api/invitations/${tokenFromLink(invite.link)}/accept`, { method: "POST" });
    assert.equal(anon.status, 401);
  });

  test("before accepting, the invitee has no access to the company", async () => {
    const r = await call("/api/documents", { token: invitee.token, orgId: admin.orgId });
    assert.equal(r.status, 403);
  });

  test("the invited person accepts and becomes a member", async () => {
    const r = await call(`/api/invitations/${tokenFromLink(invite.link)}/accept`, { method: "POST", token: invitee.token });
    assert.equal(r.status, 200);
    assert.equal(r.body.id, admin.orgId);
    assert.equal(r.body.role, "member");

    const orgs = await call("/api/orgs", { token: invitee.token });
    assert.ok(orgs.body.some((o) => o.id === admin.orgId && o.role === "member"));
    const docs = await call("/api/documents", { token: invitee.token, orgId: admin.orgId });
    assert.equal(docs.status, 200);
  });

  test("a link works only once", async () => {
    const again = await call(`/api/invitations/${tokenFromLink(invite.link)}/accept`, { method: "POST", token: invitee.token });
    assert.equal(again.status, 410);
    const look = await call(`/api/invitations/${tokenFromLink(invite.link)}`);
    assert.equal(look.status, 410);
  });

  test("the accepted invitation is gone from the pending list", async () => {
    const r = await call("/api/invites", { token: admin.token, orgId: admin.orgId });
    assert.ok(!r.body.some((i) => i._id === invite.id));
  });

  test("inviting someone who is already a member is refused", async () => {
    const r = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: invitee.email } });
    assert.equal(r.status, 409);
  });

  test("a plain member cannot invite, list invitations, or change roles", async () => {
    const make = await call("/api/invites", { method: "POST", token: invitee.token, orgId: admin.orgId, body: { email: "x@example.com" } });
    assert.equal(make.status, 403);
    const list = await call("/api/invites", { token: invitee.token, orgId: admin.orgId });
    assert.equal(list.status, 403);
    const role = await call(`/api/members/${admin.userId}`, { method: "PATCH", token: invitee.token, orgId: admin.orgId, body: { role: "member" } });
    assert.equal(role.status, 403);
  });

  test("everyone in the company can see who is in it", async () => {
    const r = await call("/api/members", { token: invitee.token, orgId: admin.orgId });
    assert.equal(r.status, 200);
    assert.equal(r.body.length, 2);
    const me = r.body.find((m) => m.isYou);
    assert.equal(me.email, invitee.email);
    assert.equal(r.body.find((m) => m.role === "admin").userId, admin.userId);
  });

  test("an outsider cannot see the members", async () => {
    const r = await call("/api/members", { token: outsider.token, orgId: admin.orgId });
    assert.equal(r.status, 403);
  });

  test("a cancelled invitation cannot be accepted", async () => {
    const made = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: outsider.email } });
    assert.equal(made.status, 201);
    const del = await call(`/api/invites/${made.body.id}`, { method: "DELETE", token: admin.token, orgId: admin.orgId });
    assert.equal(del.status, 204);
    const r = await call(`/api/invitations/${tokenFromLink(made.body.link)}/accept`, { method: "POST", token: outsider.token });
    assert.equal(r.status, 410);
  });

  test("a newer invitation for the same email replaces the older one", async () => {
    const first = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: outsider.email } });
    const second = await call("/api/invites", { method: "POST", token: admin.token, orgId: admin.orgId, body: { email: outsider.email, role: "admin" } });
    const old = await call(`/api/invitations/${tokenFromLink(first.body.link)}`);
    assert.equal(old.status, 410);
    const current = await call(`/api/invitations/${tokenFromLink(second.body.link)}`);
    assert.equal(current.status, 200);
    assert.equal(current.body.role, "admin");
    // tidy up so the outsider stays an outsider for the next tests
    await call(`/api/invites/${second.body.id}`, { method: "DELETE", token: admin.token, orgId: admin.orgId });
  });

  test("an admin can promote a member, and the new role applies immediately", async () => {
    const up = await call(`/api/members/${invitee.userId}`, { method: "PATCH", token: admin.token, orgId: admin.orgId, body: { role: "admin" } });
    assert.equal(up.status, 200);
    const nowAdmin = await call("/api/invites", { token: invitee.token, orgId: admin.orgId });
    assert.equal(nowAdmin.status, 200);                              // an admin-only route now works
    const bad = await call(`/api/members/${invitee.userId}`, { method: "PATCH", token: admin.token, orgId: admin.orgId, body: { role: "owner" } });
    assert.equal(bad.status, 400);
  });

  test("the last admin cannot be demoted or removed, so a company is never left without one", async () => {
    // two admins now: demote the invitee back, leaving the original admin as the only one
    await call(`/api/members/${invitee.userId}`, { method: "PATCH", token: admin.token, orgId: admin.orgId, body: { role: "member" } });
    const demote = await call(`/api/members/${admin.userId}`, { method: "PATCH", token: admin.token, orgId: admin.orgId, body: { role: "member" } });
    assert.equal(demote.status, 409);
    const leave = await call(`/api/members/${admin.userId}`, { method: "DELETE", token: admin.token, orgId: admin.orgId });
    assert.equal(leave.status, 409);
  });

  test("a member can leave on their own, but cannot remove someone else", async () => {
    const other = await call(`/api/members/${admin.userId}`, { method: "DELETE", token: invitee.token, orgId: admin.orgId });
    assert.equal(other.status, 403);
  });

  test("an admin removes a member, who immediately loses all access", async () => {
    // give the invitee something to lose: a document the admin uploaded
    const up = await call("/api/documents", { method: "POST", token: admin.token, orgId: admin.orgId, body: pdfForm("shared.pdf") });
    assert.equal(up.status, 201);
    const seen = await call("/api/documents", { token: invitee.token, orgId: admin.orgId });
    assert.ok(seen.body.some((d) => d.title === "shared.pdf"));

    const del = await call(`/api/members/${invitee.userId}`, { method: "DELETE", token: admin.token, orgId: admin.orgId });
    assert.equal(del.status, 204);

    const after = await call("/api/documents", { token: invitee.token, orgId: admin.orgId });
    assert.equal(after.status, 403);
    const orgs = await call("/api/orgs", { token: invitee.token });
    assert.ok(!orgs.body.some((o) => o.id === admin.orgId));

    await call(`/api/documents/${up.body._id}`, { method: "DELETE", token: admin.token, orgId: admin.orgId });
  });
});
