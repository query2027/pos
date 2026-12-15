import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createAssets } from "../../server/node/static.ts";

test("the Node host serves only the Android association file from its hidden directory", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pos-android-links-"));
  t.after(() => rm(root, { recursive: true }));
  await writeFile(join(root, "index.html"), "<title>pOS</title>");
  await mkdir(join(root, ".well-known"));
  const server = createAssets(root);
  const url = "http://localhost/.well-known/assetlinks.json";
  assert.equal((await server.fetch(new Request(url, { headers: { accept: "text/html" } }))).status, 404);
  await writeFile(join(root, ".well-known", "assetlinks.json"), "[]");
  await writeFile(join(root, ".well-known", "other.json"), "private");
  const links = await server.fetch(url);
  assert.equal(links.status, 200);
  assert.match(links.headers.get("content-type") ?? "", /application\/json/);
  assert.deepEqual(await links.json(), []);
  assert.equal((await server.fetch("http://localhost/.well-known/other.json")).status, 404);
});
