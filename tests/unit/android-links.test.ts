import assert from "node:assert/strict";
import { test } from "node:test";
import { androidLinkStatements } from "../../shared/androidLinks.ts";

const cert = Array.from({ length: 32 }, (_, n) => n.toString(16).padStart(2, "0")).join(":");

test("only an explicitly configured signed Android package is associated with the pOS site", () => {
  assert.equal(androidLinkStatements(), null);
  assert.throws(() => androidLinkStatements("in.example.pos"), /POS_ANDROID_CERT_SHA256/);
  assert.throws(() => androidLinkStatements("com.example.pos.web", cert), /POS_ANDROID_APPLICATION_ID/);
  assert.throws(() => androidLinkStatements("in.example.pos", "00:11"), /POS_ANDROID_CERT_SHA256/);
  assert.deepEqual(androidLinkStatements("in.example.pos", `${cert}, ${cert.toUpperCase()}`), [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "in.example.pos", sha256_cert_fingerprints: [cert.toUpperCase()] },
    },
  ]);
});
