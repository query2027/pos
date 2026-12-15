import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { startApp, type Client, type TestApp } from "../helpers/app.ts";
import { chargeFor, setupWorkspace } from "../helpers/workspace.ts";
import { previewFor } from "../../server/preview.ts";

let app: TestApp;
let owner: Client;
let tenant: Client;
let tenancyId = 0;
let cur = "";

before(async () => {
  app = await startApp();
  ({ owner, tenant, tenancyId, cur } = await setupWorkspace(app, "pay"));
  assert.equal((await owner.patch("/api/profile", { upiId: "asha@okhdfcbank" })).status, 200);
});

after(async () => {
  await app?.close();
});

const codeOf = (url: string) => new URL(url).pathname.split("/").pop() ?? "";

test("the owner and the tenant get the same signed pay link for a charge", async () => {
  const c = await chargeFor(owner, tenancyId, cur);
  const a = await owner.get(`/api/charges/${c.id}/pay-link`);
  assert.equal(a.status, 200);
  assert.match(a.body.url, /\/pay\/[0-9a-z]+-[\w-]{12}$/);
  const b = await tenant.get(`/api/charges/${c.id}/pay-link`);
  assert.equal(b.status, 200);
  assert.equal(b.body.url, a.body.url);
});

test("anyone with the link sees the amount and the owner's UPI ID, without signing in", async () => {
  const c = await chargeFor(owner, tenancyId, cur);
  const { body } = await owner.get(`/api/charges/${c.id}/pay-link`);
  const r = await app.call(null, "GET", `/api/pay/${codeOf(body.url)}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.amount, c.balance);
  assert.equal(r.body.month, cur);
  assert.equal(r.body.unitLabel, "G-1");
  assert.equal(r.body.tenantFirstName, "Ravi");
  assert.deepEqual(r.body.payee, { name: "Asha", upiId: "asha@okhdfcbank" });
  assert.equal(r.headers.get("cache-control"), "no-store");
  const preview = await previewFor(`/pay/${codeOf(body.url)}`);
  assert.match(preview.title, /^Pay ₹10,000 rent to Asha$/);
});

test("a forged or tampered code is refused", async () => {
  const c = await chargeFor(owner, tenancyId, cur);
  const { body } = await owner.get(`/api/charges/${c.id}/pay-link`);
  const code = codeOf(body.url);
  const forged = `${(c.id + 1).toString(36)}-${code.split("-").slice(1).join("-")}`;
  assert.equal((await app.call(null, "GET", `/api/pay/${forged}`)).status, 404);
  assert.equal((await app.call(null, "GET", "/api/pay/nonsense")).status, 404);
  assert.match((await previewFor(`/pay/${forged}`)).title, /isn't valid/);
});

test("once the tenant reports a payment, the link shows it awaiting and asks for nothing more", async () => {
  const c = await chargeFor(owner, tenancyId, cur);
  const { body } = await tenant.get(`/api/charges/${c.id}/pay-link`);
  assert.equal((await tenant.post(`/api/charges/${c.id}/payments`, { utr: "533120984467" })).status, 200);
  const r = await app.call(null, "GET", `/api/pay/${codeOf(body.url)}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "awaiting");
  assert.equal(r.body.amount, 0);
  assert.equal(r.body.pending, c.balance);
});

test("a tenant can't get a pay link for someone else's charge", async () => {
  const other = await setupWorkspace(app, "pay2");
  const c = await chargeFor(other.owner, other.tenancyId, other.cur);
  assert.equal((await tenant.get(`/api/charges/${c.id}/pay-link`)).status, 404);
  assert.equal((await owner.get(`/api/charges/${c.id}/pay-link`)).status, 404);
});
