import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { startApp, type TestApp } from "../helpers/app.ts";
import { setupWorkspace } from "../helpers/workspace.ts";
import { setBindings } from "../../server/core/env.ts";
import { setSupabaseUserLookup } from "../../server/core/supabase.ts";

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let app: TestApp;
const BASE = {
  CRON_SECRET: "test-cron-secret",
  SIGNING_SECRET: "test-signing-secret",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon-test-key",
};

before(async () => {
  app = await startApp();
  setSupabaseUserLookup(async (token) => {
    const [tag, id, email, confirmed] = token.split(":");
    if (tag !== "sb" || !id || !email) return null;
    return {
      id,
      email: email.trim().toLowerCase(),
      emailConfirmed: confirmed !== "0",
      name: "",
    };
  });
});

beforeEach(() => setBindings(BASE));

after(async () => {
  setSupabaseUserLookup(null);
  await app?.close();
});

const sbToken = (id: string, email: string, confirmed = true) => `sb:${id}:${email}:${confirmed ? 1 : 0}`;

function session(token: string, extra: Record<string, unknown> = {}, ua = PHONE) {
  return app.call(null, "POST", "/api/auth/session", { accessToken: token, name: "Asha", ...extra }, { "user-agent": ua });
}
async function signIn(id: string, email: string, ua = PHONE) {
  const r = await session(sbToken(id, email), {}, ua);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return app.sessionToken(r);
}
const me = (token: string) => app.call(token, "GET", "/api/me");

test("the config hands the browser the Supabase URL and public key, never the service key", async () => {
  setBindings({ ...BASE, SUPABASE_SERVICE_ROLE_KEY: "secret-service-key" });
  const r = await app.call(null, "GET", "/api/auth/config");
  assert.equal(r.status, 200);
  assert.equal(r.body.configured, true);
  assert.equal(r.body.supabaseUrl, "https://example.supabase.co");
  assert.equal(r.body.supabaseAnonKey, "anon-test-key");
  assert.equal(JSON.stringify(r.body).includes("secret-service-key"), false);
});

test("a Supabase token starts a session for one pOS account, the same one every time", async () => {
  const first = await signIn("11111111-aaaa", "Asha@Example.IN");
  const meFirst = await me(first);
  assert.equal(meFirst.status, 200);
  assert.equal(meFirst.body.user.email, "asha@example.in");
  assert.equal(meFirst.body.user.name, "Asha");
  const second = await signIn("11111111-aaaa", "asha@example.in", LAPTOP);
  assert.equal((await me(second)).body.user.id, meFirst.body.user.id);
  const rows = await app.sql("select id from users where email = ?", "asha@example.in");
  assert.equal(rows.length, 1);
});

test("bad, missing or unconfigured tokens start nothing", async () => {
  assert.equal((await session("not-a-token")).status, 401);
  assert.equal((await session("")).status, 401);
  setBindings({ CRON_SECRET: "x" });
  assert.equal((await session(sbToken("22", "x@example.in"))).status, 503);
});

test("an email that already has an account can't be taken by another Supabase user", async () => {
  await signIn("33", "taken@example.in");
  const r = await session(sbToken("44", "taken@example.in"));
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "user_exists");
  const rows = await app.sql<{ auth_id: string }>("select auth_id from users where email = ?", "taken@example.in");
  assert.deepEqual(
    rows.map((x) => x.auth_id),
    ["supabase:33"],
  );
});

test("closed sign-ups refuse new owners but let invitees and existing accounts in", async () => {
  await signIn("55", "before-close@example.in");
  setBindings({ ...BASE, SIGNUPS: "closed" });
  const r = await session(sbToken("66", "new-owner@example.in"));
  assert.equal(r.status, 403);
  assert.equal(r.body.code, "signup_disabled");
  assert.equal((await session(sbToken("66", "new-owner@example.in"), { invite: "abc123" })).status, 200);
  assert.equal((await session(sbToken("55", "before-close@example.in"))).status, 200);
});

test("the password hand-off signs out other devices, keeps this one, and needs this account's token", async () => {
  const phone = await signIn("77", "pw@example.in");
  const laptop = await signIn("77", "pw@example.in", LAPTOP);
  const other = sbToken("88", "someone@example.in");
  assert.equal((await app.call(phone, "POST", "/api/account/password", { accessToken: other })).status, 403);
  assert.equal((await me(laptop)).status, 200, "a refused hand-off signs nobody out");
  const ok = await app.call(phone, "POST", "/api/account/password", {
    accessToken: sbToken("77", "pw@example.in"),
  });
  assert.equal(ok.status, 200);
  const fresh = app.sessionToken(ok);
  assert.equal((await me(laptop)).status, 401);
  assert.equal((await me(phone)).status, 401);
  assert.equal((await me(fresh)).status, 200);
});

test("a session started before the last password change is refused", async () => {
  const token = await signIn("99", "cutoff@example.in");
  assert.equal((await me(token)).status, 200);
  await app.run("update users set password_changed_at = ? where email = ?", new Date(Date.now() + 60_000), "cutoff@example.in");
  assert.equal((await me(token)).status, 401);
});

test("the device list puts this device first and signs out other devices, but not this one", async () => {
  const phone = await signIn("d1", "devices@example.in");
  const laptop = await signIn("d1", "devices@example.in", LAPTOP);

  const list = await app.call(phone, "GET", "/api/account/sessions");
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 2);
  const [here, there] = list.body;
  assert.equal(here.current, true);
  assert.equal(here.userAgent, PHONE);
  assert.equal(there.userAgent, LAPTOP);
  assert.equal(here.location, "", "no Cloudflare geolocation in tests");
  for (const d of list.body) assert.match(d.id, /^[0-9a-f]{16}$/);

  assert.equal((await app.call(phone, "DELETE", `/api/account/sessions/${here.id}`)).status, 400);
  const stranger = await signIn("d2", "stranger@example.in");
  assert.equal((await app.call(stranger, "DELETE", `/api/account/sessions/${there.id}`)).status, 404);
  assert.equal((await app.call(phone, "DELETE", `/api/account/sessions/${there.id}`)).status, 200);
  assert.equal((await me(laptop)).status, 401);
  assert.equal((await me(phone)).status, 200);
});

test("sign out everywhere ends every session, this one included", async () => {
  const phone = await signIn("e1", "everywhere@example.in");
  const laptop = await signIn("e1", "everywhere@example.in", LAPTOP);
  assert.equal((await app.call(phone, "POST", "/api/account/signout-all")).status, 200);
  assert.equal((await me(phone)).status, 401);
  assert.equal((await me(laptop)).status, 401);
});

test("only owners make reset links, for their own people, and only with the service key set", async () => {
  const ws = await setupWorkspace(app, "r");
  const other = await setupWorkspace(app, "o");
  assert.equal((await ws.tenant.post("/api/members/owner-r/reset-link")).status, 403);
  assert.equal((await ws.owner.post("/api/members/owner-r/reset-link")).status, 404);
  assert.equal((await other.owner.post("/api/members/tenant-r/reset-link")).status, 404);
  assert.equal((await ws.owner.post("/api/members/nobody/reset-link")).status, 404);
  assert.equal((await ws.owner.post("/api/members/tenant-r/reset-link")).status, 501, "no SUPABASE_SERVICE_ROLE_KEY");
});
