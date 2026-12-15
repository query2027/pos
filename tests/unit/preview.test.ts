import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_PREVIEW, applyPreview, isPreviewPath, PAGE_HEADERS, previewFor, SHARE_IMAGES } from "../../server/preview.ts";

const root = join(import.meta.dirname, "../..");

function headersRule(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  let inBlock = false;
  for (const line of readFileSync(join(root, "public/_headers"), "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      inBlock = line.trim() === path;
      continue;
    }
    if (!inBlock) continue;
    const i = line.indexOf(":");
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  assert.ok(Object.keys(out).length, `no ${path} block`);
  return out;
}

const functionRoutes = (): string[] => JSON.parse(readFileSync(join(root, "public/_routes.json"), "utf8")).include;

test("page security headers match the /* block in public/_headers", () => {
  assert.deepEqual(headersRule("/*"), PAGE_HEADERS);
});

test("every preview path and the API reach Functions (public/_routes.json)", () => {
  const patterns = functionRoutes().map((p) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`));
  const runsFunctions = (p: string) => patterns.some((r) => r.test(p));
  for (const p of ["/", "/join/abc", "/verify/1a-AbcD12", "/u/xyz", "/u/xyz/", "/pay/1a-AbcD12", "/api/me", "/api/cron/daily"]) assert.ok(runsFunctions(p), p);
  for (const p of ["/assets/index.js", "/settings", "/join", "/img/og.jpg", "/sw.js"]) assert.ok(!runsFunctions(p), p);
});

test("only the app root and single-segment join, verify, unit and pay links get a preview", () => {
  for (const p of ["/", "/join/abcdefgh123", "/verify/1a-AbcD12", "/u/xyz", "/u/xyz/", "/pay/1a-AbcD12"]) assert.ok(isPreviewPath(p), p);
  for (const p of ["/api/me", "/join", "/join/", "/join/a/b", "/settings", "/verify", "/pay", "/pay/a/b"]) assert.ok(!isPreviewPath(p), p);
});

test("the app root and unit links never need the database", async () => {
  assert.deepEqual(await previewFor("/"), APP_PREVIEW);
  assert.deepEqual(await previewFor("/settings"), APP_PREVIEW);
  const unit = await previewFor("/u/some-code");
  assert.match(unit.title, /Unit QR code/);
  assert.equal(unit.image, SHARE_IMAGES.app);
});

test("a broken percent-encoding falls back to the app card instead of throwing", async () => {
  assert.deepEqual(await previewFor("/join/%E0%A4"), APP_PREVIEW);
});

test("the tags are replaced once, escaped and made absolute", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const out = applyPreview(
    html,
    {
      title: `Asha & "Co" <invite>`,
      description: "x".repeat(300),
      image: "/img/og-invite.jpg",
      imageAlt: "Card",
    },
    "https://pos.example.in",
    "https://pos.example.in/join/abc",
  );
  assert.equal(out.match(/<title>/g)?.length, 1);
  assert.equal(out.match(/property="og:title"/g)?.length, 1);
  assert.equal(out.match(/property="og:image"/g)?.length, 1);
  assert.equal(out.match(/name="description"/g)?.length, 1);
  assert.match(out, /<title>Asha &amp; &quot;Co&quot; &lt;invite&gt;<\/title>/);
  assert.match(out, /property="og:image" content="https:\/\/pos\.example\.in\/img\/og-invite\.jpg"/);
  assert.match(out, /property="og:image:secure_url"/);
  assert.match(out, /property="og:url" content="https:\/\/pos\.example\.in\/join\/abc"/);
  const description = /name="description" content="([^"]*)"/.exec(out)?.[1] ?? "";
  assert.ok(description.length <= 240 && description.endsWith("…"));
  assert.match(out, /<script type="module" src="\/src\/main\.tsx"><\/script>/);
  assert.match(out, /class="splash"/);
});

test("an http origin gets no og:image:secure_url tag", () => {
  const out = applyPreview("<html><head></head></html>", APP_PREVIEW, "http://localhost:8787", "http://localhost:8787/");
  assert.doesNotMatch(out, /secure_url/);
  assert.match(out, /content="http:\/\/localhost:8787\/img\/og\.jpg"/);
});
