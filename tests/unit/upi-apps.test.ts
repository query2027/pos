import { test } from "node:test";
import assert from "node:assert/strict";
import { appPayLink, appsFor, UPI_APPS, upiPlatform } from "../../src/lib/upiApps.ts";
import { upiLink } from "../../src/lib/links.ts";

const link = upiLink({ upiId: "asha@okhdfcbank", name: "Asha Sharma", amount: 12000, note: "Rent Dec 2026 G-1" });
const gpay = UPI_APPS.find((a) => a.id === "gpay")!;
const bhim = UPI_APPS.find((a) => a.id === "bhim")!;

test("the platform comes from the user agent, and iPads that claim to be Macs count as iOS", () => {
  assert.equal(upiPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36"), "android");
  assert.equal(upiPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)"), "ios");
  assert.equal(upiPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ios");
  assert.equal(upiPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), "desktop");
  assert.equal(upiPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");
});

test("Android opens the chosen app directly with the same payment details", () => {
  const out = appPayLink(link, gpay, "android");
  assert.ok(out.startsWith("intent://pay?"));
  assert.ok(out.endsWith("#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end"));
  const q = new URLSearchParams(out.slice("intent://pay?".length, out.indexOf("#")));
  assert.equal(q.get("pa"), "asha@okhdfcbank");
  assert.equal(q.get("am"), "12000");
  assert.equal(q.get("tn"), "Rent Dec 2026 G-1");
});

test("iOS uses each app's own scheme, and apps without one aren't offered", () => {
  assert.ok(appPayLink(link, gpay, "ios").startsWith("gpay://upi/pay?pa=asha%40okhdfcbank"));
  assert.equal(appPayLink(link, bhim, "ios"), link);
  assert.ok(!appsFor("ios").some((a) => a.id === "bhim"));
  assert.equal(appsFor("android").length, UPI_APPS.length);
  assert.deepEqual(appsFor("desktop"), []);
});

test("anything that isn't a UPI pay link is left alone", () => {
  assert.equal(appPayLink("https://example.in/pay", gpay, "android"), "https://example.in/pay");
});
