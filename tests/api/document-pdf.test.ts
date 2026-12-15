import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { startApp, type Res, type TestApp } from "../helpers/app.ts";
import { setupWorkspace } from "../helpers/workspace.ts";

let app: TestApp;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.close();
});

async function assertPdf(result: Res) {
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "application/pdf");
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.match(result.headers.get("content-disposition") ?? "", /^attachment; filename="[\w.-]+\.pdf"$/);
  assert.ok((await PDFDocument.load(result.body as Uint8Array)).getPageCount() > 0);
}

test("Android PDF exports preserve the JSON response and document permissions", async () => {
  const w = await setupWorkspace(app, "pdf");
  const other = await setupWorkspace(app, "pdf-other");
  const payment = await w.owner.post(`/api/tenancies/${w.tenancyId}/payments`, { amount: 1000, method: "cash" });
  assert.equal(payment.status, 200);
  const id = payment.body.paymentId;
  await w.owner.post(`/api/payments/${id}/receipt`);
  const receipt = `/api/payments/${id}/receipt.json`;
  const model = await w.tenant.get(receipt);
  assert.equal(model.body.kind, "receipt");
  assert.equal(model.body.amount, 1000);
  await assertPdf(await w.tenant.get(`${receipt}?format=pdf`));
  assert.equal((await other.tenant.get(`${receipt}?format=pdf`)).status, 404);
  assert.equal((await app.call(null, "GET", `${receipt}?format=pdf`)).status, 401);

  const agreement = `/api/tenancies/${w.tenancyId}/agreement.json?format=pdf`;
  assert.equal((await w.tenant.get(agreement)).status, 404);
  assert.equal((await w.owner.post(`/api/tenancies/${w.tenancyId}/agreement`)).status, 200);
  await assertPdf(await w.tenant.get(agreement));
  await assertPdf(await w.tenant.get(`/api/tenancies/${w.tenancyId}/statement.json?period=month&value=${w.cur}&format=pdf`));
  await assertPdf(await w.owner.get("/api/reports/print.json?format=pdf"));
  assert.equal((await w.tenant.get("/api/reports/print.json?format=pdf")).status, 403);
});
