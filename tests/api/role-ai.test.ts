import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { setBindings } from "../../server/core/env.ts";
import { startApp } from "../helpers/app.ts";
import { setupWorkspace } from "../helpers/workspace.ts";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+r9xoAAAAASUVORK5CYII=", "base64");

test("owner, tenant and staff can work on a repair with AI without sharing data outside their permissions", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const calls: string[] = [];
  const ai = createServer(async (req, res) => {
    assert.equal(req.url, "/v1/chat/completions");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const { messages } = JSON.parse(Buffer.concat(chunks).toString()) as { messages: { role: string; content: unknown }[] };
    assert.equal(req.headers.authorization, "Bearer test-only-key");
    const system = messages.find((m) => m.role === "system")?.content;
    let content: string;
    if (typeof system === "string" && system.includes("summarise maintenance requests")) {
      assert.match(String(messages.at(-1)?.content), /Leaking kitchen tap/);
      calls.push("request");
      content = JSON.stringify({ summary: "The kitchen tap is leaking and needs attention.", next: "Inspect the tap and replace the seal if needed." });
    } else if (Array.isArray(messages[0]?.content)) {
      const image = messages[0].content.find((part) => part.type === "image_url");
      assert.equal(image?.image_url.url, `data:image/png;base64,${PNG.toString("base64")}`);
      calls.push("scan");
      content = JSON.stringify({ amount: 1500, utr: "123456789012", status: "success", confidence: 0.9 });
    } else {
      assert.match(String(messages.at(-1)?.content), /Question: How much rent came in/);
      calls.push("report");
      content = "The report provides the rent collected in the selected period.";
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  await new Promise<void>((resolve) => ai.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => ai.close((err) => (err ? reject(err) : resolve()))));
  const address = ai.address();
  assert.ok(address && typeof address === "object");
  setBindings({ AI_BASE_URL: `http://127.0.0.1:${address.port}/v1`, AI_API_KEY: "test-only-key", SIGNING_SECRET: "test-signing-secret" });

  const w = await setupWorkspace(app, "role-ai");
  const other = await setupWorkspace(app, "role-ai-other");
  const staff = app.signIn({ id: "role-ai-staff", email: "staff@example.in", name: "Sam" });
  const invite = await w.owner.post("/api/invites", { role: "staff", name: "Sam" });
  assert.equal(invite.status, 200);
  assert.equal((await staff.post(`/api/invites/${invite.body.token}/claim`, { pin: invite.body.pin })).status, 200);
  assert.equal((await staff.get("/api/me")).body.profile.role, "staff");

  const request = await w.tenant.post("/api/requests", {
    unitId: w.unitIds[0],
    title: "Leaking kitchen tap",
    description: "The cold water tap keeps dripping after it is turned off. Please check the seal.",
  });
  assert.equal(request.status, 200);
  const requestPath = `/api/assistant/request/${request.body.id}`;
  assert.equal((await other.owner.post(requestPath)).status, 404);
  assert.equal((await w.tenant.post(requestPath)).status, 403);
  assert.equal((await staff.post("/api/assistant/ask", { question: "How much rent came in?" })).status, 403);
  assert.deepEqual(calls, []);

  assert.equal((await staff.post(requestPath)).body.source, "ai");
  assert.equal((await staff.patch(`/api/requests/${request.body.id}`, { status: "in_progress" })).status, 200);
  assert.equal((await w.tenant.get(`/api/requests/${request.body.id}`)).body.request.status, "in_progress");
  const report = await w.owner.post("/api/assistant/ask", { question: "How much rent came in?" });
  assert.equal(report.body.source, "ai");
  const scan = await w.tenant.upload("/api/payments/scan", PNG, "image/png");
  assert.equal(scan.status, 200);
  assert.equal(scan.body.ai, true);
  assert.equal(scan.body.read.amount, 1500);
  assert.equal(scan.body.read.utr, "123456789012");
  assert.deepEqual(calls, ["request", "report", "scan"]);
});
