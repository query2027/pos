import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalAuth } from "../../server/node/localAuth.ts";

let dir: string;
let auth: ReturnType<typeof createLocalAuth>;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "pos-local-auth-"));
  auth = createLocalAuth({ dir, jwtSecret: "jwt", serviceKey: "service", anonKey: "anon" });
});
after(() => rm(dir, { recursive: true, force: true }));

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await auth.handle(
    new Request(`http://x/_supabase${path}`, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as any) };
};

test("local sign-up, sign-in, user lookup and refresh work; wrong and forged credentials do not", async () => {
  const up = await call("POST", "/auth/v1/signup", { email: "A@Example.com", password: "long-enough-1", data: { name: "Asha" } });
  assert.equal(up.status, 200);
  assert.equal(up.body.user.email, "a@example.com");
  assert.equal(up.body.user.user_metadata.name, "Asha");

  assert.equal((await call("POST", "/auth/v1/signup", { email: "a@example.com", password: "long-enough-1" })).status, 422);
  assert.equal((await call("POST", "/auth/v1/signup", { email: "b@example.com", password: "short" })).status, 422);
  assert.equal((await call("POST", "/auth/v1/token?grant_type=password", { email: "a@example.com", password: "nope-nope-1" })).status, 400);

  const login = await call("POST", "/auth/v1/token?grant_type=password", { email: "a@example.com", password: "long-enough-1" });
  assert.equal(login.status, 200);
  const token = login.body.access_token as string;
  assert.equal((await call("GET", "/auth/v1/user", undefined, { authorization: `Bearer ${token}` })).body.email, "a@example.com");
  assert.equal((await call("GET", "/auth/v1/user", undefined, { authorization: `Bearer ${token.slice(0, -2)}xx` })).status, 401);
  assert.equal((await call("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: login.body.refresh_token })).status, 200);
});

test("changing the password revokes old refresh tokens and recovery links", async () => {
  const login = await call("POST", "/auth/v1/token?grant_type=password", { email: "a@example.com", password: "long-enough-1" });
  const link = await call("POST", "/auth/v1/admin/generate_link", { type: "recovery", email: "a@example.com" }, { apikey: "service" });
  assert.equal(link.status, 200);
  assert.equal((await call("POST", "/auth/v1/admin/generate_link", { type: "recovery", email: "a@example.com" }, { apikey: "wrong" })).status, 401);

  const put = await call("PUT", "/auth/v1/user", { password: "brand-new-pass-2" }, { authorization: `Bearer ${login.body.access_token}` });
  assert.equal(put.status, 200);
  assert.equal((await call("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: login.body.refresh_token })).status, 400);
  assert.equal((await call("POST", "/auth/v1/verify", { type: "recovery", token_hash: link.body.hashed_token })).status, 403);
  assert.equal((await call("POST", "/auth/v1/token?grant_type=password", { email: "a@example.com", password: "brand-new-pass-2" })).status, 200);
});
